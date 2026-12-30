package com.knutips.search;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import com.knutips.notice.NoticeBoard;

import tools.jackson.databind.json.JsonMapper;

class OntologyTest {

	final Ontology ontology = new Ontology(new JsonMapper());

	@ParameterizedTest
	@CsvSource({ "겨울방학 기숙사 신청 언제야?,동계 생활관 모집 언제야?", "긱사비 얼마야?,생활관비 얼마야?", "복전 신청 언제야?,다전공 신청 언제야?",
			"겨울 방학 근로,동계 근로", "장학금 신청 언제야?,장학금 신청 언제야?", "고래 알려줘,고래 알려줘" })
	void 학생이_쓰는_말을_학교가_쓰는_말로_바꾼다(String question, String expected) {
		assertThat(ontology.read(question).inSchoolWords()).isEqualTo(expected);
	}

	@Test
	void 줄임말은_AI에게_뜻을_알려_준다() {
		assertThat(ontology.read("국장이랑 복전 신청").explain()).isEqualTo("국장 = 국가장학금, 복전 = 다전공");
		assertThat(ontology.read("장학금 신청").explain()).isEmpty();
	}

	@Test
	void 제목에_없어도_올라온_게시판으로_주제를_안다() {
		var question = ontology.read("기숙사 방 언제 빼야 해?");
		assertThat(question.closeness(ontology.readNotice("2학기 퇴거 안내", NoticeBoard.DORMITORY))).isEqualTo(1);
		assertThat(question.closeness(ontology.readNotice("2학기 퇴거 안내", NoticeBoard.GENERAL))).isZero();
		assertThat(question.closeness(ontology.readTip("통금·외박 신청", "dorm"))).isBetween(0.5, 0.9);
	}

	@Test
	void 좁은_주제는_넓은_주제이기도_하지만_거꾸로는_아니다() {
		var scholarship = ontology.readNotice("국가장학금 1차 신청", NoticeBoard.GENERAL);
		assertThat(ontology.read("장학금 알려줘").closeness(scholarship)).isEqualTo(1);
		assertThat(ontology.read("국장 알려줘").closeness(ontology.readNotice("마일리지 장학금", NoticeBoard.SCHOLARSHIP)))
			.isZero();
	}

	@Test
	void 주제가_없는_질문은_아무_자료도_앞세우지_않는다() {
		assertThat(ontology.read("고래 알려줘").closeness(ontology.readNotice("장학금", NoticeBoard.SCHOLARSHIP))).isZero();
	}

	@ParameterizedTest
	@CsvSource({ "혼밥하기 좋은 데 있어?,학생식당,facility", "밥 먹을 데 추천,통학생도 되는 기숙사식당,facility", "심심한데 뭐 하지?,한스타워 볼링장,food",
			"놀 데 없어?,코인노래방 비교,food", "영화 보고 싶어,리클라이너 영화관 고르기,food", "밤에 배고픈데 뭐 열어?,24시간 여는 도서관 CU,facility",
			"배고파,학생식당,facility", "돈이 없어,등록금 나눠 내기와 장학금,scholar" })
	void 생활에서_쓰는_말로_물어도_꿀팁의_주제를_안다(String question, String title, String category) {
		assertThat(ontology.read(question).closeness(ontology.readTip(title, category))).isEqualTo(1);
	}

}
