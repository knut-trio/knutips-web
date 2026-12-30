package com.knutips.chat;

import java.util.regex.Pattern;

// AI 는 "~해요"로 쓰라고 해도 공지의 "~합니다"를 따라 쓸 때가 있다. 뜻이 달라지지 않는 말끝만 바꾼다
final class Speech {

	// "보입니다"처럼 "이다"가 아닌 말은 바꾸면 틀린다. 헷갈리는 글자 뒤에서는 그대로 둔다
	private static final Pattern IS = Pattern.compile("(?<=[가-힣])(?<![보모쓰붙높줄직울])입니다");

	// 문장이 이 글자로 끝나면 반말이다
	private static final Pattern CASUAL = Pattern.compile("[야어아해지게네래줘때걸](?:[.!?~…]|\\s*$)");

	private Speech() {
	}

	static boolean isCasual(String answer) {
		return CASUAL.matcher(answer).find();
	}

	static String soften(String answer) {
		String text = answer.replace("합니다", "해요")
			.replace("됩니다", "돼요")
			.replace("아닙니다", "아니에요")
			.replace("않습니다", "않아요")
			.replace("없습니다", "없어요")
			.replaceAll("(?<=[있했됐였었았겠렸졌났갔왔])습니다", "어요");
		return IS.matcher(text).replaceAll(is -> hasFinalConsonant(text.charAt(is.start() - 1)) ? "이에요" : "예요");
	}

	private static boolean hasFinalConsonant(char letter) {
		return (letter - '가') % 28 != 0;
	}

}
