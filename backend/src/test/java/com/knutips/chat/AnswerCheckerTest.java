package com.knutips.chat;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class AnswerCheckerTest {

	static final String SOURCE = """
			2. 신청기간: 2027. 1 .7.(목) 10:00 ~ 1. 13.(수) 18:00
			장학금 1,000,000원, 평점 3.5 이상, 문의 043-841-5611""";

	@ParameterizedTest
	@ValueSource(strings = { "신청은 1월 7일부터 13일까지예요.", "2027년 1월 13일 18시까지 신청해요.", "2027-01-13까지예요.",
			"1. 13.(수)까지예요.", "1/13까지예요.", "1000000원을 줘요.", "평점은 3.5점이 넘어야 해요.",
			"043-841-5611로 물어보세요.", "재학생이면 신청할 수 있어요.", "방법은 2가지예요.", "1. 접속해요.\n2. 신청해요." })
	void 자료에_있는_날짜와_숫자만_쓴_답은_통과한다(String answer) {
		assertThat(AnswerChecker.isSupported(answer, SOURCE, "언제까지야?")).isTrue();
	}

	@ParameterizedTest
	@ValueSource(strings = { "1월 14일까지 신청해요.", "2028년 1월 13일까지예요.", "7월 1일부터예요.", "2027-01-18까지예요.",
			"200만 원을 줘요.", "043-841-9999로 물어보세요.", "19시까지예요.", "https://example.com 에서 신청해요." })
	void 자료에_없는_날짜와_숫자와_주소가_있으면_막는다(String answer) {
		assertThat(AnswerChecker.isSupported(answer, SOURCE, "언제까지야?")).isFalse();
	}

	@Test
	void 질문에_나온_숫자는_다시_말해도_되지만_날짜는_안_된다() {
		assertThat(AnswerChecker.isSupported("4학년도 신청할 수 있어요.", SOURCE, "4학년인데 돼?")).isTrue();
		assertThat(AnswerChecker.isSupported("네, 2월 20일까지예요.", SOURCE, "2월 20일까지 맞지?")).isFalse();
	}

}
