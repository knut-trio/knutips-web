package com.knutips.search;

import java.time.LocalDate;

/**
 * @param url 공지의 원문 링크. 꿀팁은 앱 안에서 열어서 null 이다
 * @param deadline 공지의 신청 마감일. 모르면 null
 * @param targetUnknown 누구에게 하는 공지인지 읽지 못해서 원문을 확인해야 하는지
 * @param score 질문과 가까운 정도. 1 에 가까울수록 가깝다
 */
public record SearchResult(Type type, String id, String title, String url, LocalDate deadline, boolean targetUnknown,
		double score) {

	public enum Type {

		TIP, NOTICE

	}

}
