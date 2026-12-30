package com.knutips.chat;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.function.Predicate;
import java.util.regex.Pattern;
import java.util.stream.Stream;

import org.springframework.stereotype.Component;

import com.knutips.notice.Notice;
import com.knutips.notice.NoticeBoard;
import com.knutips.notice.NoticeProperties;
import com.knutips.notice.NoticeRepository;
import com.knutips.search.SearchResult;
import com.knutips.search.Student;

// "오늘 올라온 공지 뭐야?"처럼 날짜로 찾는 질문. 뜻으로 찾으면 엉뚱한 글이 나와서 AI 없이 올라온 날로 고른다
@Component
class RecentNotices {

	private static final int MAX_NOTICES = 5;

	// 긴 말을 먼저 적는다. "있어요"에서 "요"만 지우면 안 된다
	private static final Pattern FILLER = Pattern.compile("오늘|어제|이번\\s*주|최근|최신|요즘|방금|지금|새로운|새로|새|올라온|나온|등록된|뜬"
			+ "|공지사항|공지|소식|목록|학교|어떤|무슨|뭐가|뭐|무엇|있어요|있나요|있어|있나|있니|예요|이에요|인가요|야"
			+ "|알려\\s*줘|알려\\s*주세요|보여\\s*줘|보여\\s*주세요|좀|중에|에서|거|것|들|은|는|이|가|을|를|의|에|요|[\\s?!.,~]");

	private final NoticeRepository noticeRepository;

	private final NoticeProperties noticeProperties;

	RecentNotices(NoticeRepository noticeRepository, NoticeProperties noticeProperties) {
		this.noticeRepository = noticeRepository;
		this.noticeProperties = noticeProperties;
	}

	// 공지 목록을 묻는 질문이 아니면 비어 있다. 예: "휴학 공지 알려줘"는 휴학을 찾아야 한다
	Optional<ChatAnswer> answer(String question, Student student, LocalDate today) {
		if (!question.contains("공지")) {
			return Optional.empty();
		}
		String rest = question;
		Predicate<NoticeBoard> asked = board -> false;
		boolean named = false;
		for (Topic topic : Topic.values()) {
			String without = topic.words.matcher(rest).replaceAll(" ");
			if (!without.equals(rest)) {
				rest = without;
				asked = asked.or(topic.boards::contains);
				named = true;
			}
		}
		for (NoticeBoard board : NoticeBoard.values()) {
			if (board.getDepartment() != null && rest.contains(board.getDepartment())) {
				rest = rest.replace(board.getDepartment(), " ");
				asked = asked.or(board::equals);
				named = true;
			}
		}
		if (!FILLER.matcher(rest).replaceAll("").isEmpty()) {
			return Optional.empty();
		}
		Predicate<NoticeBoard> visible = named ? asked : board -> board.isFor(student.department());
		return Optional.of(list(question, visible, today));
	}

	private ChatAnswer list(String question, Predicate<NoticeBoard> visible, LocalDate today) {
		List<Notice> notices = noticeRepository.findAll()
			.stream()
			.filter(notice -> visible.test(notice.getBoard()))
			.sorted(Comparator.comparing(Notice::getPostedOn).thenComparing(Notice::getId).reversed())
			.toList();
		if (notices.isEmpty()) {
			return ChatAnswer.notices("아직 모아 둔 공지가 없어요.", List.of());
		}
		String day = question.contains("오늘") ? "오늘" : question.contains("어제") ? "어제"
				: question.matches(".*이번\\s*주.*") ? "이번 주에" : null;
		if (day == null) {
			return ChatAnswer.notices("가장 최근에 올라온 공지예요.", toResults(notices.stream()));
		}
		LocalDate from = switch (day) {
			case "오늘" -> today;
			case "어제" -> today.minusDays(1);
			default -> today.with(DayOfWeek.MONDAY);
		};
		LocalDate to = day.equals("어제") ? from : today;
		List<Notice> found = notices.stream()
			.filter(notice -> !notice.getPostedOn().isBefore(from) && !notice.getPostedOn().isAfter(to))
			.toList();
		if (found.isEmpty()) {
			return ChatAnswer.notices(day + " 올라온 공지는 찾지 못했어요. 대신 가장 최근 공지를 보여 드릴게요.", toResults(notices.stream()));
		}
		String more = found.size() > MAX_NOTICES ? " 그중 " + MAX_NOTICES + "개를 보여 드릴게요." : "";
		return ChatAnswer.notices(day + " 올라온 공지는 " + found.size() + "개예요." + more, toResults(found.stream()));
	}

	private List<SearchResult> toResults(Stream<Notice> notices) {
		return notices.limit(MAX_NOTICES)
			.map(notice -> SearchResult.of(notice, noticeProperties.articleUrl(notice), notice.readLabels(), 1))
			.toList();
	}

	private enum Topic {

		ACADEMIC("학사", NoticeBoard.ACADEMIC), SCHOLARSHIP("장학금|장학", NoticeBoard.SCHOLARSHIP),
		GENERAL("일반", NoticeBoard.GENERAL), EVENT("행사", NoticeBoard.EVENT),
		DORMITORY("기숙사|생활관", NoticeBoard.DORMITORY), JOB("채용|취업", NoticeBoard.RECRUIT, NoticeBoard.CAREER);

		private final Pattern words;

		private final List<NoticeBoard> boards;

		Topic(String words, NoticeBoard... boards) {
			this.words = Pattern.compile(words);
			this.boards = List.of(boards);
		}

	}

}
