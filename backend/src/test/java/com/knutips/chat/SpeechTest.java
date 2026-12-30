package com.knutips.chat;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class SpeechTest {

	@ParameterizedTest
	@CsvSource({ "마일리지 장학금 신청이 가능합니다.,마일리지 장학금 신청이 가능해요.", "아직 시작되지 않았습니다.,아직 시작되지 않았어요.",
			"신청할 수 있습니다.,신청할 수 있어요.", "휴학생은 받을 수 없습니다.,휴학생은 받을 수 없어요.", "1월 13일까지입니다.,1월 13일까지예요.",
			"마감은 13일입니다.,마감은 13일이에요.", "2월에 지급됩니다.,2월에 지급돼요.", "대상이 아닙니다.,대상이 아니에요.",
			"창문으로 보입니다.,창문으로 보입니다.", "1월 13일까지 신청해요.,1월 13일까지 신청해요." })
	void 말끝을_해요로_바꾼다(String answer, String expected) {
		assertThat(Speech.soften(answer)).isEqualTo(expected);
	}

}
