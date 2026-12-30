package com.knutips.search;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.function.Predicate;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

import com.knutips.notice.NoticeBoard;

import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

// 학생이 쓰는 말과 학교가 쓰는 말, 주제 사이의 관계를 적은 사전(ontology.json)을 읽는다
@Component
public class Ontology {

	private final Map<String, Concept> concepts;

	// 긴 말부터 찾는다. "기숙사비"를 "기숙사"로 읽으면 안 된다
	private final List<Word> words;

	public Ontology(JsonMapper jsonMapper) {
		try (InputStream file = new ClassPathResource("ontology.json").getInputStream()) {
			List<Concept> all = jsonMapper.readValue(file, new TypeReference<>() {
			});
			this.concepts = all.stream().collect(Collectors.toMap(Concept::name, Function.identity()));
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
		this.words = concepts.values()
			.stream()
			.flatMap(concept -> Stream.concat(Stream.of(concept.name()), concept.words().stream())
				.map(word -> new Word(word, toPattern(word), concept)))
			.sorted(Comparator.comparingInt((Word word) -> word.text().replace(" ", "").length())
				.reversed()
				.thenComparing(Word::text))
			.toList();
	}

	public Question read(String question) {
		List<Mention> mentions = new ArrayList<>();
		for (Word word : words) {
			Matcher matcher = word.pattern().matcher(question);
			while (matcher.find()) {
				if (mentions.stream().allMatch(other -> matcher.end() <= other.start() || matcher.start() >= other.end())) {
					mentions.add(new Mention(matcher.start(), matcher.end(), matcher.group(), word.concept()));
				}
			}
		}
		// "신청"은 생활관을 물을 때만 "모집"이다
		Set<String> found = mentions.stream()
			.flatMap(mention -> withParents(mention.concept()).stream())
			.collect(Collectors.toSet());
		return new Question(question,
				mentions.stream()
					.filter(mention -> mention.concept().within() == null || found.contains(mention.concept().within()))
					.sorted(Comparator.comparingInt(Mention::start))
					.toList());
	}

	Set<String> readNotice(String title, NoticeBoard board) {
		return readTitle(title, concept -> concept.boards().contains(board));
	}

	Set<String> readTip(String title, String categoryId) {
		return readTitle(title, concept -> concept.tips().contains(categoryId));
	}

	// 프로필에서 고른 관심사에 드는 주제
	Set<String> topicsOf(List<String> interests) {
		return concepts.values()
			.stream()
			.filter(concept -> concept.interests().stream().anyMatch(interests::contains))
			.map(Concept::name)
			.collect(Collectors.toSet());
	}

	private Set<String> readTitle(String title, Predicate<Concept> isPlace) {
		return concepts.values()
			.stream()
			.filter(concept -> isPlace.test(concept) || concept.isIn(title))
			.flatMap(concept -> withParents(concept).stream())
			.collect(Collectors.toSet());
	}

	// 국가장학금은 장학금이기도 하다
	private Set<String> withParents(Concept concept) {
		Set<String> names = new HashSet<>();
		for (Concept now = concept; now != null; now = now.parent() == null ? null : concepts.get(now.parent())) {
			names.add(now.name());
		}
		return names;
	}

	private static Pattern toPattern(String word) {
		return Pattern.compile(word.replace(" ", "")
			.chars()
			.mapToObj(letter -> Pattern.quote(String.valueOf((char) letter)))
			.collect(Collectors.joining("\\s*")));
	}

	/**
	 * 질문에 나온 주제들
	 */
	public record Question(String text, List<Mention> mentions) {

		public boolean hasTopic() {
			return !mentions.isEmpty();
		}

		// 뜻으로 찾을 때 쓴다. 말이 매끄럽지 않아도 된다
		String inSchoolWords() {
			StringBuilder written = new StringBuilder(text);
			mentions.reversed().forEach(mention -> written.replace(mention.start(), mention.end(), mention.concept().name()));
			return written.toString();
		}

		// 자료가 질문의 주제를 얼마나 담고 있는지. 모두 담았으면 1, 주제가 하나도 안 맞으면 0
		double closeness(Set<String> topics) {
			Set<Concept> asked = mentions.stream().map(Mention::concept).collect(Collectors.toSet());
			Set<Concept> matched = asked.stream()
				.filter(concept -> topics.contains(concept.name()))
				.collect(Collectors.toSet());
			if (matched.stream().allMatch(concept -> concept.within() != null)) {
				return 0;
			}
			return (double) weigh(matched) / weigh(asked);
		}

		private static int weigh(Set<Concept> concepts) {
			return concepts.stream().mapToInt(concept -> concept.within() == null ? 2 : 1).sum();
		}

		// AI 가 "복전"을 "복학"으로 읽지 않게 알려 준다. 예: 복전 = 다전공
		public String explain() {
			Map<String, String> meanings = new LinkedHashMap<>();
			mentions.stream()
				.filter(mention -> mention.concept().within() == null)
				.filter(mention -> !mention.word().replace(" ", "").equals(mention.concept().name().replace(" ", "")))
				.forEach(mention -> meanings.put(mention.word(), mention.concept().name()));
			return meanings.entrySet()
				.stream()
				.map(meaning -> meaning.getKey() + " = " + meaning.getValue())
				.collect(Collectors.joining(", "));
		}

	}

	record Mention(int start, int end, String word, Concept concept) {
	}

	private record Word(String text, Pattern pattern, Concept concept) {
	}

	/**
	 * @param name 학교 공지에 쓰는 말
	 * @param words 같은 뜻으로 학생이 쓰는 말
	 * @param titles 제목에 이 말이 있어도 이 주제다. 질문에서는 읽지 않는다
	 * @param parent 더 넓은 주제
	 * @param within 이 주제를 함께 물을 때만 읽는다. words 는 제목에서 읽지 않는다
	 * @param boards 여기에 올라온 공지는 모두 이 주제다
	 * @param tips 이 분류의 꿀팁은 모두 이 주제다
	 * @param interests 프로필에서 이 관심사를 고르면 이 주제의 공지를 먼저 추천한다
	 */
	record Concept(String name, List<String> words, List<String> titles, String parent, String within,
			List<NoticeBoard> boards, List<String> tips, List<String> interests) {

		Concept {
			words = words == null ? List.of() : words;
			titles = titles == null ? List.of() : titles;
			boards = boards == null ? List.of() : boards;
			tips = tips == null ? List.of() : tips;
			interests = interests == null ? List.of() : interests;
		}

		boolean isIn(String title) {
			String text = title.replaceAll("\\s", "");
			return Stream.of(List.of(name), within == null ? words : List.<String>of(), titles)
				.flatMap(List::stream)
				.anyMatch(word -> text.contains(word.replace(" ", "")));
		}

	}

}
