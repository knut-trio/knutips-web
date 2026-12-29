package com.knutips.tip;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.springframework.beans.factory.SmartInitializingSingleton;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

// 서버가 켜질 때마다 DB 의 꿀팁을 원본 파일과 똑같이 맞춘다. 꿀팁은 DB 가 아니라 원본 파일에서 고친다.
// 넣는 동안 빈 목록이 보이지 않도록, 요청을 받기 시작하기 전에 끝낸다
@Component
public class TipImporter implements SmartInitializingSingleton {

	private final TipRepository tipRepository;

	private final JsonMapper jsonMapper;

	public TipImporter(TipRepository tipRepository, JsonMapper jsonMapper) {
		this.tipRepository = tipRepository;
		this.jsonMapper = jsonMapper;
	}

	@Override
	@Transactional
	public void afterSingletonsInstantiated() {
		List<Tip> tips = readTips();
		tipRepository.deleteByIdNotIn(tips.stream().map(Tip::getId).toList());
		tipRepository.saveAll(tips);
	}

	private List<Tip> readTips() {
		List<Category> categories = read("data/categories.json", new TypeReference<>() {
		});
		Map<String, TipDetail> details = read("data/tips.json", new TypeReference<>() {
		});

		List<Tip> tips = new ArrayList<>();
		for (Category category : categories) {
			for (Topic topic : category.topics()) {
				for (Card card : topic.cards()) {
					tips.add(new Tip(card.image(), tips.size(), category.id(), category.name(), topic.name(),
							card.title(), details.get(card.image())));
				}
			}
		}
		return tips;
	}

	private <T> T read(String path, TypeReference<T> type) {
		try (InputStream file = new ClassPathResource(path).getInputStream()) {
			return jsonMapper.readValue(file, type);
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}

	private record Category(String id, String name, List<Topic> topics) {
	}

	private record Topic(String name, List<Card> cards) {
	}

	private record Card(String title, String image) {
	}

}
