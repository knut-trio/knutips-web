package com.knutips.chat;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

// 신청 기간이 1차, 2차로 나뉜 공지에서 AI 는 기간을 빼고 답할 때가 있다. 공지에 적힌 기간을 그대로 읽어 붙인다
final class Rounds {

	// 예: 1차 신청기간 : 2027. 1. 8.(금) 09:00 ~ 2. 26.(금) 18:00
	private static final Pattern ROUND = Pattern.compile(
			"(?m)^[^가-힣A-Za-z0-9\\n]*(\\d차)\\s*[가-힣 ]{0,8}?(?:신청|접수|모집|제출)\\s*(?:기간|기한|일정)\\s*[:：]\\s*(\\d[^~\\n]*~\\s*\\d.*)$");

	private static final Pattern DATE = Pattern.compile("(?:\\d{4}\\.\\s*)?(?<!\\d)0?(\\d{1,2})\\.\\s*0?(\\d{1,2})(?!\\d)\\.?");

	private static final Pattern APPLYING = Pattern.compile("신청|접수|모집|제출");

	private Rounds() {
	}

	// 신청을 말하는 답에 마지막 날이 하나라도 빠졌으면 모든 기간을, 아니면 빈 글을 준다
	static String missing(String answer, String notice) {
		Map<String, String> rounds = new LinkedHashMap<>();
		Matcher round = ROUND.matcher(notice);
		while (round.find()) {
			String period = DATE.matcher(round.group(2)).replaceAll("$1월 $2일").replaceAll("\\s+", " ").strip();
			// 대상마다 기간이 따로 있는 공지다
			if (rounds.put(round.group(1), period) != null) {
				return "";
			}
		}
		if (rounds.size() < 2 || !APPLYING.matcher(answer).find() || rounds.values()
			.stream()
			.allMatch(period -> AnswerChecker.hasDates(answer, period.substring(period.indexOf('~'))))) {
			return "";
		}
		return rounds.entrySet()
			.stream()
			.map(each -> each.getKey() + ": " + each.getValue())
			.collect(Collectors.joining("\n", "\n신청 기간은 이렇게 나뉘어요.\n", ""));
	}

}
