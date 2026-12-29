package com.knutips.notice;

import java.time.Duration;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * @param pages 게시판마다 목록을 몇 쪽까지 볼지. 한 쪽에 10개쯤 있다
 * @param delay 요청 하나를 보내고 쉬는 시간. 학교 서버에 부담을 주지 않으려고 둔다
 */
@ConfigurationProperties("knutips.notices")
public record NoticeProperties(String baseUrl, int pages, Duration delay) {

	public String articleUrl(Notice notice) {
		return baseUrl + notice.getBoard().noticePath(notice.getId());
	}

}
