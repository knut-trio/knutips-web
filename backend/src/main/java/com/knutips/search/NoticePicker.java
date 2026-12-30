package com.knutips.search;

import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;
import java.util.Set;

import org.springframework.stereotype.Component;

import com.knutips.notice.Notice;
import com.knutips.notice.NoticeLabels;
import com.knutips.notice.NoticeRepository;

// 학생이 먼저 챙길 공지를 고른다. AI 를 쓰지 않는다
@Component
public class NoticePicker {

	private static final int MAX_PICKS = 3;

	private final NoticeRepository noticeRepository;

	private final Ontology ontology;

	public NoticePicker(NoticeRepository noticeRepository, Ontology ontology) {
		this.noticeRepository = noticeRepository;
		this.ontology = ontology;
	}

	/**
	 * 아직 신청할 수 있는 공지만, 관심 주제인 것, 대상이 확인된 것, 마감이 가까운 것부터 준다
	 * @param interests 프로필에서 고른 관심 주제. 예: scholar
	 */
	public List<Notice> pick(Student student, List<String> interests, LocalDate today) {
		Set<String> topics = ontology.topicsOf(interests == null ? List.of() : interests);
		return noticeRepository.findAll()
			.stream()
			.filter(notice -> notice.getBoard().isFor(student.department()))
			.map(notice -> new Candidate(notice, notice.readLabels()))
			.filter(candidate -> candidate.isOpen(today) && student.matches(candidate.labels()))
			.sorted(Comparator.comparing((Candidate candidate) -> !isAbout(candidate.notice(), topics))
				.thenComparing(candidate -> candidate.labels().targetUnknown())
				.thenComparing(candidate -> candidate.labels().deadline())
				.thenComparing(candidate -> candidate.notice().getId()))
			.limit(MAX_PICKS)
			.map(Candidate::notice)
			.toList();
	}

	private boolean isAbout(Notice notice, Set<String> topics) {
		return ontology.readNotice(notice.getTitle(), notice.getBoard()).stream().anyMatch(topics::contains);
	}

	private record Candidate(Notice notice, NoticeLabels labels) {

		boolean isOpen(LocalDate today) {
			return labels.deadline() != null && !labels.deadline().isBefore(today);
		}

	}

}
