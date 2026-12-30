package com.knutips.chat;

import java.util.List;

import com.knutips.search.SearchResult;

/**
 * @param sources 답에 쓴 자료. LINKS_ONLY 이면 찾은 자료 전부, NOTICES 이면 고른 공지다
 */
public record ChatAnswer(Status status, String answer, List<SearchResult> sources) {

	public enum Status {

		// 자료로 답했다 / 답을 믿을 수 없어 자료만 준다 / 자료가 없다 / 올라온 날로 고른 공지다 / 인사 같은 일상 대화다
		ANSWERED, LINKS_ONLY, NOT_FOUND, NOTICES, TALK

	}

	static ChatAnswer linksOnly(List<SearchResult> found) {
		return new ChatAnswer(Status.LINKS_ONLY, "정확한 답을 확인하지 못해서 관련 있어 보이는 자료를 모았어요.", found);
	}

	static ChatAnswer notFound() {
		return new ChatAnswer(Status.NOT_FOUND, "모아 둔 꿀팁과 공지에서 찾지 못했어요. 다른 말로 물어보거나 학교 홈페이지에서 확인해 주세요.",
				List.of());
	}

	// 무엇을 못 찾았는지 짚고, 어디서 알 수 있는지 알려 준다
	static ChatAnswer notFound(String topic, boolean live) {
		return new ChatAnswer(Status.NOT_FOUND, live
				? "저는 실시간 정보를 볼 수 없어서 ‘" + topic + "’ 질문에는 답하기 어려워요. 인터넷에서 검색하면 가장 정확해요. 학교 공지나 꿀팁은 바로 찾아 드릴게요."
				: "‘" + topic + "’에 대한 내용은 아직 모아 둔 자료에 없어요. 학교 홈페이지나 학과사무실에서 확인하는 게 가장 정확해요. 장학금, 기숙사, 버스, 맛집 같은 것은 바로 찾아 드릴게요.",
				List.of());
	}

	static ChatAnswer notices(String answer, List<SearchResult> notices) {
		return new ChatAnswer(Status.NOTICES, answer, notices);
	}

	static ChatAnswer talk(String answer) {
		return new ChatAnswer(Status.TALK, answer, List.of());
	}

}
