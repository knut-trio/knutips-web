package com.knutips.tip;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.web.server.context.WebServerInitializedEvent;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.context.event.EventListener;
import org.springframework.core.io.ClassPathResource;
import org.springframework.test.web.servlet.MockMvc;

import com.knutips.TestcontainersConfiguration;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

// 실제 MySQL 을 켜고, 서버가 켜질 때 원본 파일이 그대로 들어갔는지 본다
@Import(TestcontainersConfiguration.class)
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@AutoConfigureMockMvc
class TipApiTest {

	@Autowired
	MockMvc mockMvc;

	@Autowired
	JsonMapper jsonMapper;

	@Autowired
	TipImporter tipImporter;

	@Autowired
	TipRepository tipRepository;

	@Autowired
	CountWhenOpened countWhenOpened;

	@Test
	void 요청을_받기_시작할_때는_꿀팁이_이미_들어_있다() throws Exception {
		assertThat(countWhenOpened.tips).isEqualTo(read("data/tips.json").size());
	}

	@Test
	void 목록은_원본_파일의_모든_꿀팁을_같은_순서로_준다() throws Exception {
		List<String> expected = new ArrayList<>();
		for (JsonNode category : read("data/categories.json")) {
			for (JsonNode topic : category.get("topics")) {
				for (JsonNode card : topic.get("cards")) {
					expected.add(String.join("|", card.get("image").asString(), category.get("id").asString(),
							category.get("name").asString(), topic.get("name").asString("없음"),
							card.get("title").asString()));
				}
			}
		}

		List<String> actual = new ArrayList<>();
		for (JsonNode tip : getJson("/api/tips")) {
			actual.add(String.join("|", tip.get("id").asString(), tip.get("categoryId").asString(),
					tip.get("categoryName").asString(), tip.get("topicName").asString("없음"),
					tip.get("title").asString()));
		}

		assertThat(expected).isNotEmpty();
		assertThat(actual).isEqualTo(expected);
	}

	@Test
	void 상세_내용은_원본_파일과_똑같다() throws Exception {
		JsonNode details = read("data/tips.json");

		assertThat(details.propertyNames()).isNotEmpty();
		for (String id : details.propertyNames()) {
			assertThat(getJson("/api/tips/" + id).get("detail")).as(id).isEqualTo(details.get(id));
		}
	}

	@Test
	void 없는_꿀팁은_404다() throws Exception {
		mockMvc.perform(get("/api/tips/none-01")).andExpect(status().isNotFound());
	}

	@Test
	void 다시_넣으면_원본에서_빠진_꿀팁은_지우고_바뀐_꿀팁은_되돌린다() throws Exception {
		long count = tipRepository.count();
		TipDetail detail = new TipDetail(null, null, null, null, null,
				List.of(new TipDetail.Section(null, List.of("내용"))), null, null, null, null);
		tipRepository.save(new Tip("removed-01", 999, "food", "맛집", null, "원본에 없는 꿀팁", detail));
		tipRepository.save(new Tip("schedule-01", 999, "food", "맛집", null, "예전 제목", detail));

		tipImporter.afterSingletonsInstantiated();

		assertThat(tipRepository.count()).isEqualTo(count);
		assertThat(tipRepository.existsById("removed-01")).isFalse();
		mockMvc.perform(get("/api/tips/schedule-01"))
			.andExpect(jsonPath("$.categoryId").value("schedule"))
			.andExpect(jsonPath("$.title").value(read("data/categories.json")
				.at("/0/topics/0/cards/0/title").asString()));
	}

	private JsonNode getJson(String path) throws Exception {
		return jsonMapper.readTree(mockMvc.perform(get(path))
			.andExpect(status().isOk())
			.andReturn().getResponse().getContentAsByteArray());
	}

	private JsonNode read(String path) throws IOException {
		try (var file = new ClassPathResource(path).getInputStream()) {
			return jsonMapper.readTree(file);
		}
	}

	// 서버가 요청을 받기 시작하는 순간의 꿀팁 수를 적어 둔다
	@TestConfiguration
	static class CountWhenOpened {

		@Autowired
		TipRepository tipRepository;

		long tips;

		@EventListener(WebServerInitializedEvent.class)
		void opened() {
			tips = tipRepository.count();
		}

	}

}
