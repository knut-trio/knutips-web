package com.knutips.search;

import java.time.LocalDate;

import com.knutips.notice.Notice;
import com.knutips.notice.NoticeLabels;
import com.knutips.tip.Tip;

/**
 * @param url 공지의 원문 링크. 꿀팁은 앱 안에서 열어서 null 이다
 * @param postedOn 공지가 올라온 날. 꿀팁은 null
 * @param deadline 공지의 신청 마감일. 모르면 null
 * @param targetUnknown 누구에게 하는 공지인지 읽지 못해서 원문을 확인해야 하는지
 * @param score 질문과 가까운 정도. 클수록 가깝다. 주제가 맞으면 더 커진다
 */
public record SearchResult(Type type, String id, String title, String url, LocalDate postedOn, LocalDate deadline,
		boolean targetUnknown, double score) {

	public static SearchResult of(Notice notice, String url, NoticeLabels labels, double score) {
		return new SearchResult(Type.NOTICE, String.valueOf(notice.getId()), notice.getTitle(), url, notice.getPostedOn(),
				labels.deadline(), labels.targetUnknown(), score);
	}

	public static SearchResult of(Tip tip, double score) {
		return new SearchResult(Type.TIP, tip.getId(), tip.getTitle(), null, null, null, false, score);
	}

	public enum Type {

		TIP, NOTICE

	}

}
