package com.knutips.search;

import static com.knutips.notice.StudentStatus.ENROLLED;
import static com.knutips.notice.StudentStatus.GRADUATING;
import static com.knutips.notice.StudentStatus.NEW;
import static com.knutips.notice.StudentStatus.ON_LEAVE;
import static com.knutips.notice.StudentStatus.RETURNING;
import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Set;

import org.junit.jupiter.api.Test;

import com.knutips.notice.NoticeLabels;
import com.knutips.notice.StudentStatus;

class StudentTest {

	@Test
	void 아는_것만_AI_에_알려_줄_말로_적는다() {
		assertThat(new Student(ENROLLED, 3, "컴퓨터공학과", 2023).describe()).isEqualTo("재학생, 3학년, 컴퓨터공학과, 2023학번");
		assertThat(new Student(null, null, null, null).describe()).isEmpty();
	}

	@Test
	void 대상에_없는_학생_상태는_거른다() {
		assertThat(status(ON_LEAVE).matches(statuses(ENROLLED))).isFalse();
		assertThat(status(ENROLLED).matches(statuses(RETURNING))).isFalse();
		assertThat(status(ENROLLED).matches(statuses(ENROLLED, NEW))).isTrue();
	}

	@Test
	void 졸업예정자_복학생_신입생은_재학생_공지도_본다() {
		assertThat(List.of(GRADUATING, RETURNING, NEW)).allMatch(status -> status(status).matches(statuses(ENROLLED)));
	}

	@Test
	void 휴학생은_복학_공지를_재학생은_졸업_공지를_본다() {
		assertThat(status(ON_LEAVE).matches(statuses(RETURNING))).isTrue();
		assertThat(status(ENROLLED).matches(statuses(GRADUATING))).isTrue();
	}

	@Test
	void 대상에_없는_학년은_거른다() {
		NoticeLabels labels = labels(Set.of(ENROLLED), Set.of(1, 2, 3), List.of());

		assertThat(new Student(ENROLLED, 4, null, null).matches(labels)).isFalse();
		assertThat(new Student(ENROLLED, 3, null, null).matches(labels)).isTrue();
	}

	@Test
	void 신입생도_된다고_적힌_공지는_신입생의_학년을_보지_않는다() {
		NoticeLabels labels = labels(Set.of(ENROLLED, NEW), Set.of(2, 3), List.of());

		assertThat(new Student(NEW, 1, null, null).matches(labels)).isTrue();
		assertThat(new Student(ENROLLED, 1, null, null).matches(labels)).isFalse();
	}

	@Test
	void 대상에_없는_학과는_거른다() {
		NoticeLabels labels = labels(Set.of(), Set.of(), List.of("컴퓨터학부", "건축학부"));

		assertThat(new Student(null, null, "행정학부", null).matches(labels)).isFalse();
		assertThat(new Student(null, null, "컴퓨터학부", null).matches(labels)).isTrue();
		// 학과가 어느 학부에 속하는지는 모르므로 거르지 않는다
		assertThat(new Student(null, null, "건축학과", null).matches(labels)).isTrue();
	}

	@Test
	void 공지나_학생의_정보를_모르면_거르지_않는다() {
		assertThat(new Student(ON_LEAVE, 4, "행정학부", null).matches(labels(Set.of(), Set.of(), List.of()))).isTrue();
		assertThat(new Student(null, null, null, null).matches(labels(Set.of(NEW), Set.of(1), List.of("건축학부")))).isTrue();
	}

	private static Student status(StudentStatus status) {
		return new Student(status, null, null, null);
	}

	private static NoticeLabels statuses(StudentStatus... statuses) {
		return labels(Set.of(statuses), Set.of(), List.of());
	}

	private static NoticeLabels labels(Set<StudentStatus> statuses, Set<Integer> grades, List<String> departments) {
		return new NoticeLabels(null, null, statuses, grades, departments);
	}

}
