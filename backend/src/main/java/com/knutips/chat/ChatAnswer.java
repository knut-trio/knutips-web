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

	static ChatAnswer notices(String answer, List<SearchResult> notices) {
		return new ChatAnswer(Status.NOTICES, answer, notices);
	}

	static ChatAnswer talk(String answer) {
		return new ChatAnswer(Status.TALK, answer, List.of());
	}

}
