package com.knutips.search;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Comparator;
import java.util.List;

import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.knutips.notice.Notice;
import com.knutips.notice.NoticeLabels;
import com.knutips.notice.NoticeProperties;
import com.knutips.notice.NoticeRepository;

// 묻지 않아도 먼저 보여 줄 공지를 고른다. AI 를 쓰지 않는다. 학생 정보가 주소에 남지 않게 POST 로 받는다
@RestController
@RequestMapping("/api/picks")
public class PickController {

	private static final int MAX_PICKS = 3;

	private final NoticeRepository noticeRepository;

	private final NoticeProperties noticeProperties;

	public PickController(NoticeRepository noticeRepository, NoticeProperties noticeProperties) {
		this.noticeRepository = noticeRepository;
		this.noticeProperties = noticeProperties;
	}

	// 아직 신청할 수 있는 공지만, 대상이 확인된 것과 마감이 가까운 것부터 준다
	@PostMapping
	public List<Pick> pick(@RequestBody Student student) {
		LocalDate today = LocalDate.now(ZoneId.of("Asia/Seoul"));
		return noticeRepository.findAll()
			.stream()
			.filter(notice -> notice.getBoard().isFor(student.department()))
			.map(notice -> new Candidate(notice, notice.readLabels()))
			.filter(candidate -> candidate.isOpen(today) && student.matches(candidate.labels()))
			.map(this::toPick)
			.sorted(Comparator.comparing(Pick::targetUnknown).thenComparing(Pick::deadline).thenComparing(Pick::id))
			.limit(MAX_PICKS)
			.toList();
	}

	private Pick toPick(Candidate candidate) {
		Notice notice = candidate.notice();
		return new Pick(SearchResult.Type.NOTICE, String.valueOf(notice.getId()), notice.getTitle(),
				noticeProperties.articleUrl(notice), candidate.labels().deadline(),
				candidate.labels().targetUnknown());
	}

	public record Pick(SearchResult.Type type, String id, String title, String url, LocalDate deadline,
			boolean targetUnknown) {
	}

	private record Candidate(Notice notice, NoticeLabels labels) {

		boolean isOpen(LocalDate today) {
			return labels.deadline() != null && !labels.deadline().isBefore(today);
		}

	}

}
