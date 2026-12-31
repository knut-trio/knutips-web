package com.knutips.chat;

import java.time.Month;
import java.time.MonthDay;
import java.util.HashSet;
import java.util.Set;
import java.util.regex.MatchResult;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

// AI 가 쓴 답의 날짜, 숫자, 주소가 자료에 정말 있는지 본다. 뜻이 맞는지는 알 수 없다
final class AnswerChecker {

	// 예: 1월 13일 / 2027-01-13 / 1. 13. / 1/13
	private static final Pattern DATE = Pattern.compile("(?<!\\d)(\\d{1,2})\\s*[.월/-]\\s*(\\d{1,2})(?!\\d)");

	private static final Pattern NUMBER = Pattern.compile("\\d+(?:,\\d{3})*");

	// 200만 원의 "200만"
	private static final Pattern MANY = Pattern.compile("(\\d+(?:,\\d{3})*)\\s*만");

	// 오후 6시, 오후 6:00
	private static final Pattern AFTERNOON = Pattern.compile("오후\\s*(\\d{1,2})(?::00|(?=\\s*시|:))");

	private static final Pattern URL = Pattern.compile("(?:https?://|www\\.)[\\w./?=&%~#-]+");

	// AI 가 한국어 답에 중국어를 섞을 때가 있다
	private static final Pattern HAN = Pattern.compile("\\p{IsHan}+");

	// 자료에 없어도 되는 숫자: 줄 앞의 번호와 "2가지" 같은 개수
	private static final Pattern COUNT = Pattern.compile("(?m)^\\s*\\d+[.)]\\s|\\d+\\s*(?:가지|개|번째)");

	private AnswerChecker() {
	}

	static boolean isSupported(String answer, String sources, String question) {
		String written = COUNT.matcher(answer).replaceAll(" ");
		Set<String> numbers = readNumbers(sources);
		numbers.addAll(readNumbers(question));
		// 자료의 "18시"를 "오후 6시"로 쉽게 바꿔 말한 것은 맞는 답이다
		written = AFTERNOON.matcher(written)
			.replaceAll(time -> numbers.contains(String.valueOf(Integer.parseInt(time.group(1)) % 12 + 12)) ? "" : time.group());
		return readDates(sources).containsAll(readDates(written)) && numbers.containsAll(readNumbers(written))
				&& HAN.matcher(written).results().map(MatchResult::group).allMatch((sources + question)::contains)
				&& URL.matcher(written).results().map(MatchResult::group).allMatch(sources::contains);
	}

	static boolean hasDates(String answer, String period) {
		return readDates(answer).containsAll(readDates(period));
	}

	private static Set<MonthDay> readDates(String text) {
		Set<MonthDay> dates = new HashSet<>();
		Matcher date = DATE.matcher(text);
		// "2027.1.13"에서 1.13 을 찾으려고 한 글자씩 옮겨 가며 본다
		for (int from = 0; date.find(from); from = date.start() + 1) {
			int month = Integer.parseInt(date.group(1));
			int day = Integer.parseInt(date.group(2));
			if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
				dates.add(MonthDay.of(month, Math.min(day, Month.of(month).maxLength())));
			}
		}
		return dates;
	}

	private static Set<String> readNumbers(String text) {
		String plain = MANY.matcher(text).replaceAll(many -> normalize(many.group(1)) + "0000");
		return NUMBER.matcher(plain).results().map(result -> normalize(result.group())).collect(Collectors.toSet());
	}

	private static String normalize(String number) {
		return number.replace(",", "").replaceFirst("^0+(?=\\d)", "");
	}

}
