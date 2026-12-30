package com.knutips.chat;

import java.util.List;
import java.util.Optional;
import java.util.regex.Pattern;

import org.springframework.stereotype.Component;

import com.knutips.search.Student;

// "내가 누구야?"에는 AI 없이 학생이 넣은 정보를 그대로 보여 준다. AI 는 자기를 묻는 말과 헷갈린다
@Component
class AboutMe {

	private static final String CALL = "(?:(?:안녕\\S*|누티야|아니|근데|그럼|그래서)[\\s,!]+)*";

	private static final String END = "(?:\\s*너\\s*말고)?[\\s?!.~]*";

	private static final Pattern WHO = Pattern
		.compile(CALL + "(?:내가|나는|난|나|제가|저는|저)\\s*누(?:구|군)[가-힣]{0,4}(?:\\s*(?:알아|알고\\s*있어|말해\\s*줘|맞혀\\s*봐)요?)?" + END);

	private static final String ITEM = "(?:관심사|관심\\s*주제|학번|학년|학과|전공|학교\\s*정보|정보|프로필)";

	private static final Pattern MINE = Pattern.compile(CALL + "(?:내|나의|제)\\s*" + ITEM + "(?:\\s*(?:,|이랑|랑|하고|과|와)?\\s*" + ITEM
			+ ")*(?:이|가|은|는|을|를)?\\s*(?:뭐|뭔|무엇|몇|알아|알고\\s*있|기억|말해|알려|보여)[가-힣]{0,4}(?:\\s*(?:줘|주세요|있어|있어요))?" + END);

	private final Interests interestNames;

	AboutMe(Interests interestNames) {
		this.interestNames = interestNames;
	}

	Optional<ChatAnswer> answer(String question, Student student, List<String> interests) {
		if (!WHO.matcher(question).matches() && !MINE.matcher(question).matches()) {
			return Optional.empty();
		}
		String about = student.describe();
		String liked = interestNames.describe(interests);
		if (about.isEmpty() && liked.isEmpty()) {
			return Optional.of(ChatAnswer.talk("아직 넣은 정보가 없어서 누구인지 몰라요. 프로필에 학과, 학년, 관심사를 넣으면 맞춰서 찾아 드릴게요."));
		}
		return Optional.of(ChatAnswer.talk("제가 아는 내용이에요.\n"
				+ (about.isEmpty() ? "" : "학교 정보: " + about.replaceFirst("\\d\\d(\\d\\d학번)$", "$1") + "\n")
				+ (liked.isEmpty() ? "" : "관심사: " + liked + "\n") + "바뀐 것이 있으면 프로필에서 고쳐 주세요."));
	}

}
