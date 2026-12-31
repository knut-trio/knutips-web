package com.knutips.chat;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class RoundsTest {

	private static final String LEAVE = """
			가. 휴학 신청기간
			1차 신청기간 : 2027. 1. 8.(금) 09:00 ~ 2. 26.(금) 18:00
			※ 군 휴학자(입영통지서 발급자)는 12.22.(화)부터 휴학 가능
			2차 신청기간 : 2027. 3.  2.(화) 09:00 ~ 3. 19.(금) 18:00
			3차 신청기간 : 2027. 3. 22.(월) 09:00 ~ 3. 26.(금) 18:00""";

	private static final String ALL = "\n신청 기간은 이렇게 나뉘어요.\n1차: 1월 8일(금) 09:00 ~ 2월 26일(금) 18:00\n2차: 3월 2일(화) 09:00 ~ 3월 19일(금) 18:00\n3차: 3월 22일(월) 09:00 ~ 3월 26일(금) 18:00";

	@Test
	void 답에_빠진_기간이_있으면_모든_기간을_붙인다() {
		assertThat(Rounds.missing("재학생은 3차 기간인 3월 22일부터 3월 26일까지 방문 신청해요.", LEAVE)).isEqualTo(ALL);
		assertThat(Rounds.missing("통합정보시스템에서 신청해요.", LEAVE)).isEqualTo(ALL);
	}

	@Test
	void 줄_앞에_기호가_있고_신청_앞에_다른_말이_있어도_읽는다() {
		assertThat(Rounds.missing("수강신청시스템에서 신청해요.", """
				- 1차 수강신청 기간 : 2026. 11. 17.(화) 10:00 ~ 11. 20.(금) 18:00
				- 2차 수강신청 기간 : 2026. 11. 30.(월) 10:00 ~ 12. 02.(수) 18:00"""))
			.isEqualTo("\n신청 기간은 이렇게 나뉘어요.\n1차: 11월 17일(화) 10:00 ~ 11월 20일(금) 18:00\n2차: 11월 30일(월) 10:00 ~ 12월 2일(수) 18:00");
	}

	@Test
	void 붙일_필요가_없으면_비어_있다() {
		assertThat(Rounds.missing("1차는 2월 26일, 2차는 3월 19일, 3차는 3월 26일까지 신청해요.", LEAVE)).isEmpty();
		assertThat(Rounds.missing("한 번에 두 학기까지 쉴 수 있어요.", LEAVE)).isEmpty();
		assertThat(Rounds.missing("온라인으로 신청해요.", "1차 신청기간 : 2027. 1. 8. ~ 2. 26.")).isEmpty();
	}

	@Test
	void 같은_차수가_두_번_나오면_누구의_기간인지_몰라서_붙이지_않는다() {
		assertThat(Rounds.missing("온라인으로 신청해요.", LEAVE + "\n1차 신청기간 : 2027. 5. 1. ~ 5. 2.")).isEmpty();
	}

}
