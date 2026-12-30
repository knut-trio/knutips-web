package com.knutips.notice;

import java.util.regex.Pattern;

// 공지 대상에 적히는 학생 상태와, 글에서 찾을 말
public enum StudentStatus {

	ENROLLED("재학생", "재학생"), ON_LEAVE("휴학생", "휴학생"), RETURNING("복학생", "복학생"),
	NEW("신입생·편입생", "신입생|편입생"), GRADUATING("졸업예정자", "졸업\\s*(?:예정|희망)");

	private final String text;

	private final Pattern words;

	StudentStatus(String text, String words) {
		this.text = text;
		this.words = Pattern.compile(words);
	}

	public String text() {
		return text;
	}

	boolean isIn(String text) {
		return words.matcher(text).find();
	}

}
