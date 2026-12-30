package com.knutips.notice;

import java.time.LocalDate;
import java.util.List;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/notices")
public class NoticeController {

	private final NoticeRepository noticeRepository;

	private final NoticeProperties properties;

	public NoticeController(NoticeRepository noticeRepository, NoticeProperties properties) {
		this.noticeRepository = noticeRepository;
		this.properties = properties;
	}

	// 최근 공지 100개. 본문은 주지 않고 원문 링크로 보낸다
	@GetMapping
	public List<NoticeResponse> list(@RequestParam(required = false) NoticeBoard board) {
		List<Notice> notices = board == null ? noticeRepository.findTop100ByOrderByPostedOnDescIdDesc()
				: noticeRepository.findTop100ByBoardOrderByPostedOnDescIdDesc(board);
		return notices.stream().map(this::toResponse).toList();
	}

	// 공지를 모으는 학과. 학생이 자기 학과를 고를 때 보여 준다
	@GetMapping("/departments")
	public List<String> departments() {
		return NoticeBoard.departments();
	}

	private NoticeResponse toResponse(Notice notice) {
		return new NoticeResponse(notice.getId(), notice.getBoard(), notice.getTitle(), notice.getDepartment(),
				notice.getPostedOn(), notice.getStartsOn(), notice.getEndsOn(), notice.getAttachments(),
				properties.articleUrl(notice), notice.readLabels());
	}

	public record NoticeResponse(long id, NoticeBoard board, String title, String department, LocalDate postedOn,
			LocalDate startsOn, LocalDate endsOn, List<String> attachments, String url,
			NoticeLabels labels) {
	}

}
