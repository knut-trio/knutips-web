package com.knutips.search;

import static com.knutips.notice.StudentStatus.ENROLLED;
import static com.knutips.notice.StudentStatus.GRADUATING;
import static com.knutips.notice.StudentStatus.NEW;
import static com.knutips.notice.StudentStatus.ON_LEAVE;
import static com.knutips.notice.StudentStatus.RETURNING;

import java.util.Collections;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import com.knutips.notice.NoticeLabels;
import com.knutips.notice.StudentStatus;

/**
 * 질문한 학생. 모르는 값은 null 이고, 그 조건으로는 거르지 않는다. 저장하지 않는다.
 *
 * @param entryYear 입학한 해. 23학번이면 2023
 */
public record Student(StudentStatus status, Integer grade, String department, Integer entryYear) {

	// 확실히 대상이 아닐 때만 false 다. 공지에 조건이 안 적혀 있으면 대상으로 본다
	boolean matches(NoticeLabels labels) {
		return matchesStatus(labels.statuses()) && matchesGrade(labels) && matchesDepartment(labels.departments());
	}

	// AI 에 알려 줄 말. 예: 재학생, 3학년, 컴퓨터공학과, 2023학번. 아는 것이 없으면 빈 글이다
	public String describe() {
		return Stream
			.of(status == null ? null : status.text(), grade == null ? null : grade + "학년", department,
					entryYear == null ? null : entryYear + "학번")
			.filter(Objects::nonNull)
			.collect(Collectors.joining(", "));
	}

	private boolean matchesStatus(Set<StudentStatus> targets) {
		return status == null || targets.isEmpty() || !Collections.disjoint(targets, relatedStatuses());
	}

	// 졸업예정자도 재학생이고, 복학생과 신입생은 곧 재학생이 된다. 휴학생에게는 복학 공지가 필요하다
	private Set<StudentStatus> relatedStatuses() {
		return switch (status) {
			case ENROLLED, GRADUATING -> Set.of(ENROLLED, GRADUATING);
			case RETURNING -> Set.of(RETURNING, ENROLLED);
			case NEW -> Set.of(NEW, ENROLLED);
			case ON_LEAVE -> Set.of(ON_LEAVE, RETURNING);
		};
	}

	private boolean matchesGrade(NoticeLabels labels) {
		// "신입생 또는 2~3학년 재학생"처럼 신입생은 학년과 따로 적는다
		boolean allowedAsNew = status == NEW && labels.statuses().contains(NEW);
		return grade == null || labels.grades().isEmpty() || allowedAsNew || labels.grades().contains(grade);
	}

	// 학과가 어느 학부에 속하는지는 모른다. 학과끼리, 학부끼리만 비교하고 나머지는 거르지 않는다
	private boolean matchesDepartment(List<String> targets) {
		if (department == null || targets.isEmpty() || targets.contains(department)) {
			return true;
		}
		String kind = department.endsWith("학과") ? "학과" : "학부";
		return !department.endsWith(kind) || !targets.stream().allMatch(target -> target.endsWith(kind));
	}

}
