package com.knutips.search;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.function.DoubleFunction;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import org.springframework.stereotype.Service;

import com.knutips.ai.AiProperties;
import com.knutips.ai.OllamaClient;
import com.knutips.notice.Notice;
import com.knutips.notice.NoticeLabels;
import com.knutips.notice.NoticeProperties;
import com.knutips.notice.NoticeRepository;
import com.knutips.search.SearchResult.Type;
import com.knutips.tip.Tip;
import com.knutips.tip.TipDetail;
import com.knutips.tip.TipRepository;

// 학생에게 맞지 않는 공지를 거르고, 질문과 뜻이 가까운 꿀팁과 공지를 찾는다
@Service
public class SearchService {

	private static final int MAX_RESULTS = 5;

	// 질문의 주제를 모두 담은 자료는 이만큼 앞세운다
	private static final double TOPIC_BONUS = 0.1;

	// 질문의 주제를 모두 담은 자료는 뜻이 조금 멀어도 보여 준다
	private static final double MIN_TOPIC_SCORE = 0.4;

	// AI 에 한 번에 보낼 글 수
	private static final int BATCH_SIZE = 16;

	private final TipRepository tipRepository;

	private final NoticeRepository noticeRepository;

	private final NoticeProperties noticeProperties;

	private final OllamaClient ollamaClient;

	private final AiProperties aiProperties;

	private final Ontology ontology;

	// 자료가 많지 않아 메모리에 둔다. 서버를 다시 켜면 첫 질문 때 다시 만든다
	private final Map<String, float[]> vectors = new HashMap<>();

	public SearchService(TipRepository tipRepository, NoticeRepository noticeRepository,
			NoticeProperties noticeProperties, OllamaClient ollamaClient, AiProperties aiProperties,
			Ontology ontology) {
		this.tipRepository = tipRepository;
		this.noticeRepository = noticeRepository;
		this.noticeProperties = noticeProperties;
		this.ollamaClient = ollamaClient;
		this.aiProperties = aiProperties;
		this.ontology = ontology;
	}

	public List<Found> search(String question, Student student, LocalDate today) {
		Ontology.Question asked = ontology.read(question);
		List<Document> documents = Stream
			.concat(tipRepository.findAllByOrderByPosition().stream().map(this::toDocument),
					noticeRepository.findAll()
						.stream()
						.filter(notice -> notice.getBoard().isFor(student.department())
								|| notice.getBoard().isNamedIn(question))
						.map(this::toDocument))
			.filter(document -> document.isFor(student, today))
			.toList();
		Map<String, float[]> known = prepareVectors(documents.stream().map(Document::text).toList());
		float[] questionVector = ollamaClient.embed(List.of(asked.inSchoolWords())).getFirst();

		return documents.stream()
			.flatMap(document -> score(document, asked, similarity(questionVector, known.get(document.text()))).stream())
			.sorted(Comparator.comparingDouble((Found found) -> found.result().score()).reversed())
			.limit(MAX_RESULTS)
			.toList();
	}

	// 찾은 자료가 아니면 비어 있다
	private Optional<Found> score(Document document, Ontology.Question asked, double similarity) {
		double closeness = asked.closeness(document.topics());
		boolean onTopic = closeness == 1;
		if (similarity < (onTopic ? MIN_TOPIC_SCORE : aiProperties.minScore())) {
			return Optional.empty();
		}
		double score = similarity + TOPIC_BONUS * closeness;
		return Optional.of(new Found(document.toResult().apply(score), document.source(), document.text(), onTopic));
	}

	// 이 학생에게 보여 줄 글 가운데 아직 안 읽은 글만 AI 에 보낸다
	private synchronized Map<String, float[]> prepareVectors(List<String> texts) {
		List<String> missing = texts.stream().distinct().filter(text -> !vectors.containsKey(text)).toList();
		for (int start = 0; start < missing.size(); start += BATCH_SIZE) {
			List<String> batch = missing.subList(start, Math.min(start + BATCH_SIZE, missing.size()));
			List<float[]> embedded = ollamaClient.embed(batch);
			for (int i = 0; i < batch.size(); i++) {
				vectors.put(batch.get(i), embedded.get(i));
			}
		}
		return Map.copyOf(vectors);
	}

	private static double similarity(float[] a, float[] b) {
		double dot = 0;
		double lengthA = 0;
		double lengthB = 0;
		for (int i = 0; i < a.length; i++) {
			dot += a[i] * b[i];
			lengthA += a[i] * a[i];
			lengthB += b[i] * b[i];
		}
		return dot / Math.sqrt(lengthA * lengthB);
	}

	private Document toDocument(Tip tip) {
		TipDetail detail = tip.getDetail();
		List<String> lines = new ArrayList<>();
		lines.add(Stream.of(tip.getCategoryName(), tip.getTopicName(), tip.getTitle())
			.filter(Objects::nonNull)
			.collect(Collectors.joining(" > ")));
		lines.add(detail.place());
		lines.add(detail.time());
		detail.content().forEach(section -> {
			lines.add(section.title());
			lines.addAll(section.items());
		});
		lines.add(detail.caution());
		return new Document(score -> new SearchResult(Type.TIP, tip.getId(), tip.getTitle(), null, null, null, false, score),
				"꿀팁", ontology.readTip(tip.getTitle(), tip.getCategoryId()), null, join(lines));
	}

	private Document toDocument(Notice notice) {
		NoticeLabels labels = notice.readLabels();
		return new Document(score -> SearchResult.of(notice, noticeProperties.articleUrl(notice), labels, score),
				"학교 공지(" + notice.getDepartment() + ")", ontology.readNotice(notice.getTitle(), notice.getBoard()), labels,
				join(List.of(notice.getTitle(), notice.getContent())));
	}

	private static String join(List<String> lines) {
		return lines.stream().filter(Objects::nonNull).collect(Collectors.joining("\n"));
	}

	/**
	 * @param source 어디에 있는 자료인지. 예: 학교 공지(충주생활관)
	 * @param text 찾을 때 읽은 글 전체. 앱에는 보내지 않는다
	 * @param onTopic 질문의 주제를 모두 담고 있는지
	 */
	public record Found(SearchResult result, String source, String text, boolean onTopic) {
	}

	// labels 는 공지에만 있다
	private record Document(DoubleFunction<SearchResult> toResult, String source, Set<String> topics,
			NoticeLabels labels, String text) {

		boolean isFor(Student student, LocalDate today) {
			if (labels == null) {
				return true;
			}
			boolean closed = labels.deadline() != null && labels.deadline().isBefore(today);
			return !closed && student.matches(labels);
		}

	}

}
