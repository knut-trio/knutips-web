package com.knutips.chat;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.List;
import java.util.stream.Collectors;

import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

// 화면이 보내는 관심사 id 를 AI 가 알아듣는 이름으로 바꾼다. 예: scholar 는 장학금
@Component
class Interests {

	private final List<Interest> interests;

	Interests(JsonMapper jsonMapper) {
		try (InputStream file = new ClassPathResource("data/interests.json").getInputStream()) {
			this.interests = jsonMapper.readValue(file, new TypeReference<>() {
			});
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}

	// 목록에 없는 id 는 뺀다. 고른 것이 없으면 빈 글이다
	String describe(List<String> ids) {
		return ids == null ? "" : interests.stream()
			.filter(interest -> ids.contains(interest.id()))
			.map(Interest::name)
			.collect(Collectors.joining(", "));
	}

	private record Interest(String id, String name) {
	}

}
