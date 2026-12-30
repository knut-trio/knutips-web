package com.knutips.search;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;

import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.knutips.notice.Notice;
import com.knutips.notice.NoticeLabels;
import com.knutips.notice.NoticeProperties;
import com.knutips.notice.StudentStatus;

// 묻지 않아도 먼저 보여 줄 공지를 준다. 학생 정보가 주소에 남지 않게 POST 로 받는다
@RestController
@RequestMapping("/api/picks")
public class PickController {

	private final NoticePicker noticePicker;

	private final NoticeProperties noticeProperties;

	public PickController(NoticePicker noticePicker, NoticeProperties noticeProperties) {
		this.noticePicker = noticePicker;
		this.noticeProperties = noticeProperties;
	}

	@PostMapping
	public List<Pick> pick(@RequestBody PickRequest request) {
		Student student = new Student(request.status(), request.grade(), request.department(), null);
		return noticePicker.pick(student, request.interests(), LocalDate.now(ZoneId.of("Asia/Seoul")))
			.stream()
			.map(this::toPick)
			.toList();
	}

	private Pick toPick(Notice notice) {
		NoticeLabels labels = notice.readLabels();
		return new Pick(SearchResult.Type.NOTICE, String.valueOf(notice.getId()), notice.getTitle(),
				noticeProperties.articleUrl(notice), labels.deadline(), labels.targetUnknown());
	}

	/**
	 * @param interests 프로필에서 고른 관심 주제. 예: scholar
	 */
	public record PickRequest(StudentStatus status, Integer grade, String department, List<String> interests) {
	}

	public record Pick(SearchResult.Type type, String id, String title, String url, LocalDate deadline,
			boolean targetUnknown) {
	}

}
