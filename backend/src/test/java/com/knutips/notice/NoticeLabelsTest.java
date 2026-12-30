package com.knutips.notice;

import static com.knutips.notice.StudentStatus.ENROLLED;
import static com.knutips.notice.StudentStatus.GRADUATING;
import static com.knutips.notice.StudentStatus.NEW;
import static com.knutips.notice.StudentStatus.ON_LEAVE;
import static com.knutips.notice.StudentStatus.RETURNING;
import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

// 글은 지어냈고, 쓰는 방식은 실제 공지에서 본 것이다
class NoticeLabelsTest {

	@ParameterizedTest
	@CsvSource(delimiter = '|', textBlock = """
			다. 신청기간: 2027.1.25.(월)~2027.2.5.(금)                     | 2027-02-05
			가. 신청기간 : 2027. 1 .4.(월). 9:00 ~ 1. 15.(금) 18:00까지     | 2027-01-15
			1. 신청 기간: 2026. 12. 30.(수) 10시 ~ 2027. 1. 13.(수) 18시까지 | 2027-01-13
			○ 신청기간: 2026. 12. 10.(목) ~ 12. 16(수)                     | 2026-12-16
			· 모집기간: 12. 10.(목) ~ 1. 5.(화), 선착순 30명                 | 2027-01-05
			▪️ 모집 기간 : ~ 2027. 1. 22.(금)                              | 2027-01-22
			3. 접수기한: 2027년 1월 15일(금)까지                             | 2027-01-15
			1) 접수기간 : 2026년 12월 14일(월) ~ 2027년 1월 4일(월)           | 2027-01-04
			3. 신청 및 서류제출 기간 : 2027. 1. 4.(월) ~ 1. 18.(월) 18:00까지  | 2027-01-18
			1. (신청일정) 2026. 11. 24.(화) 9시 ~ 2027. 1. 7.(목) 18시        | 2027-01-07
			(기한) 2026.11.30.(월) 18:00까지                               | 2026-11-30
			[ 신청방법 ] 2026.12.1.(화)~2027.1.5.(화). / 홈페이지 신청         | 2027-01-05
			- 최종 복학 마감일 : 2027. 3. 12.(금)                           | 2027-03-12
			""")
	void 마감일을_읽는다(String line, LocalDate deadline) {
		assertThat(read(line).deadline()).isEqualTo(deadline);
	}

	@Test
	void 신청을_여러_번_받으면_마지막_마감일이다() {
		assertThat(read("""
				2. 수강신청 기간
				- 1차 수강신청 기간 : 2026. 11. 17.(화) 10:00 ~ 11. 20.(금) 18:00
				- 2차 수강신청 기간 : 2026. 11. 30.(월) 10:00 ~ 12. 02.(수) 18:00
				3. 수강료 납부기간 : 2026. 12. 07.(월) ~ 12. 09.(수)""").deadline()).isEqualTo("2026-12-02");
	}

	@Test
	void 기간을_다음_줄에_적어도_읽는다() {
		assertThat(read("2. 신청기간\n2027. 1. 4.(월) ~ 1. 8.(금)").deadline()).isEqualTo("2027-01-08");
	}

	@ParameterizedTest
	@ValueSource(strings = { "운영 기간 : 2027. 1. 4. ~ 1. 8.", "※ 신청기간 이후 복학생은 2027. 3. 12.까지 가능",
			"※ 신청기간: 2027. 3. 12.까지 복학생만 가능", "신청기간: 추후 공지", "신청기간: 2027. 1. 4. ~ 예산 소진 시까지",
			"신청기간: 2027. 13. 40.까지" })
	void 신청_마감일이_아니면_비워_둔다(String line) {
		assertThat(read(line).deadline()).isNull();
	}

	@Test
	void 대상에_적힌_학생_상태를_읽는다() {
		assertThat(read("가. 신청대상: 재학생, 휴학생, 졸업생").statuses()).containsExactly(ENROLLED, ON_LEAVE);
		assertThat(read("3. (신청대상) 신입생, 편입생, 복학생").statuses()).containsExactly(RETURNING, NEW);
		assertThat(read("가. 신청대상: 2027년 8월 졸업 희망자").statuses()).containsExactly(GRADUATING);
	}

	@ParameterizedTest
	@CsvSource(delimiter = '|', textBlock = """
			우리대학 1,2,3학년 재학생                                    | 1 2 3
			2026년 기준 2~3학년 재학생                                   | 2 3
			전공무관 3학년~4학년(전문대 및 농업계 대학 1학년 2학기 이상)      | 3 4
			2학년 이상                                                 | 2 3 4
			4학년                                                     | 4
			2024학년도 1학기 재학생(캠퍼스·학과·학년 무관)                  | ''
			""")
	void 대상에_적힌_학년을_읽는다(String target, String grades) {
		assertThat(read("○ 지원대상 : " + target).grades().stream().map(String::valueOf)
			.collect(Collectors.joining(" "))).isEqualTo(grades);
	}

	@Test
	void 대상에_적힌_학과를_읽는다() {
		assertThat(read("""
				나. 신청대상 : 아래 학부 소속의 복학생
				※ 대상학부: 컴퓨터학부,건축학부, 행정학부
				다. 신청방법 : 소속학과에 제출""").departments()).containsExactly("컴퓨터학부", "건축학부", "행정학부");
		assertThat(read("지원자격 : 소속학과 추천을 받은 재학생").departments()).isEmpty();
		assertThat(read("지원자격 : 전략학과 프로그램에 참여한 재학생").departments()).isEmpty();
	}

	@Test
	void 대상이_아래_줄에_있으면_다음_항목_전까지_읽는다() {
		NoticeLabels labels = read("""
				[ 지원대상 ]
				○ 국내 대학 재학생
				○ 3학년
				※ 휴학생은 복학 후 신청
				[ 지원조건 ]
				○ 신입생 멘토 활동""");

		assertThat(labels.target()).isEqualTo("○ 국내 대학 재학생\n○ 3학년");
		assertThat(labels.statuses()).containsExactly(ENROLLED);
		assertThat(labels.grades()).containsExactly(3);
	}

	@Test
	void 제외한다고_적힌_학생은_대상으로_보지_않는다() {
		assertThat(read("신청대상: 재학생(휴학생 제외)").statuses()).containsExactly(ENROLLED);
		assertThat(read("신청대상: 재학생\n- 간호학과, 건축학과 신청 불가").departments()).isEmpty();
		assertThat(read("1. 신청대상: 재학생\n- 간호학과, 건축학과 신청 불가\n2. 문의").departments()).isEmpty();
	}

	@ParameterizedTest
	@ValueSource(strings = { "2. 자격요건: 첨부파일 참고\n- 가형: 1학년 재학생", "재학생 여러분의 많은 참여 바랍니다.", "3. 평가대상: 4학년 과목", "" })
	void 대상을_모르면_비워_둔다(String content) {
		assertThat(read(content)).isEqualTo(new NoticeLabels(null, null, Set.of(), Set.of(),
				List.of()));
	}

	@ParameterizedTest
	@CsvSource(delimiter = '|', textBlock = """
			[정식품] 신입사원 공개채용(~1.4)          | 2027-01-04
			[현대] 부트캠프 9기 모집(~12/30)          | 2026-12-30
			[테크] 경력사원 채용(~2027.01.17.)        | 2027-01-17
			특강 모집(~ 1. 27.)                     | 2027-01-27
			(12/11) 직무박람회 안내                  |
			[오알] 신입사원 채용(~채용 시 마감)        |
			""")
	void 본문에_마감일이_없으면_제목에서_읽는다(String title, LocalDate deadline) {
		assertThat(NoticeLabels.read(title, "내용", LocalDate.of(2026, 12, 15)).deadline()).isEqualTo(deadline);
		assertThat(NoticeLabels.read(title, "신청기간: ~ 2027. 3. 1.", LocalDate.of(2026, 12, 15)).deadline())
			.isEqualTo(LocalDate.of(2027, 3, 1));
	}

	private static NoticeLabels read(String content) {
		return NoticeLabels.read("제목", content, LocalDate.of(2026, 12, 15));
	}

}
