package com.knutips.chat;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Optional;
import java.util.Random;
import java.util.regex.Pattern;

import org.springframework.stereotype.Component;

import com.knutips.search.SearchResult;
import com.knutips.tip.Tip;
import com.knutips.tip.TipRepository;

// "꿀팁 알려줘"처럼 무엇인지 말하지 않은 질문에는 AI 없이 꿀팁 몇 개를 골라 준다. 관심 주제를 골랐으면 그중에서 고른다
@Component
class TipList {

	private static final int MAX_TIPS = 5;

	private static final Pattern ANY_TIP = Pattern.compile("(?:오늘의?|아무|학교|학교생활|교통대|요즘|유용한|다른|좋은|나한테|나에게|맞는|\\s)*꿀팁(?:들|을|이|은|좀|하나|몇\\s*개|뭐|\\s)*"
			+ "(?:알려\\s*(?:줘|주세요)|보여\\s*(?:줘|주세요)|추천\\s*(?:해\\s*줘|해\\s*주세요)?|줘|있어|있어요|있나요)?(?:요|[\\s?!.~])*");

	private final TipRepository tipRepository;

	TipList(TipRepository tipRepository) {
		this.tipRepository = tipRepository;
	}

	Optional<ChatAnswer> answer(String question, List<String> interests, LocalDate today) {
		if (!ANY_TIP.matcher(question).matches()) {
			return Optional.empty();
		}
		List<SearchResult> tips = pick(interests, today, MAX_TIPS);
		return tips.isEmpty() ? Optional.empty()
				: Optional.of(new ChatAnswer(ChatAnswer.Status.ANSWERED, "이런 꿀팁이 있어요. 궁금한 것을 누르면 자세히 볼 수 있어요.", tips));
	}

	// 하루 동안은 같은 꿀팁을 준다
	List<SearchResult> pick(List<String> interests, LocalDate today, int limit) {
		List<Tip> tips = new ArrayList<>(tipRepository.findAllByOrderByPosition());
		List<Tip> liked = tips.stream()
			.filter(tip -> interests != null && interests.contains(tip.getCategoryId()))
			.toList();
		if (!liked.isEmpty()) {
			tips = new ArrayList<>(liked);
		}
		Collections.shuffle(tips, new Random(today.toEpochDay()));
		return tips.stream().limit(limit).map(tip -> SearchResult.of(tip, 1)).toList();
	}

}
