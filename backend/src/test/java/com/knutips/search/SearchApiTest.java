package com.knutips.search;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.InetSocketAddress;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;

import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import com.knutips.TestcontainersConfiguration;
import com.knutips.notice.Notice;
import com.knutips.notice.NoticeBoard;
import com.knutips.notice.NoticeRepository;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

// AI 대신 같은 낱말이 있으면 가깝다고 답하는 작은 서버를 켠다. 실제 AI 의 정확도는 재지 않는다
@Import(TestcontainersConfiguration.class)
@SpringBootTest
@AutoConfigureMockMvc
class SearchApiTest {

	static final LocalDate TODAY = LocalDate.now(ZoneId.of("Asia/Seoul"));

	static final List<String> WORDS = List.of("고래", "낙타", "기린");

	static final JsonMapper JSON = new JsonMapper();

	static final HttpServer ai = startAi();

	static final List<String> embedded = new CopyOnWriteArrayList<>();

	static volatile boolean broken;

	@Autowired
	NoticeRepository noticeRepository;

	@Autowired
	MockMvc mockMvc;

	@DynamicPropertySource
	static void properties(DynamicPropertyRegistry registry) {
		registry.add("knutips.ai.base-url", () -> "http://localhost:" + ai.getAddress().getPort());
	}

	@BeforeEach
	void reset() {
		noticeRepository.deleteAll();
		broken = false;
	}

	@AfterAll
	static void stop() {
		ai.stop(0);
	}

	@Test
	void 질문과_가까운_공지를_원문_링크와_함께_준다() throws Exception {
		save(1, "고래 장학금", "신청대상: 재학생\n신청기간: ~ " + TODAY);
		save(2, "낙타 특강", "내용");

		search("고래 알려줘", "").andExpect(status().isOk())
			.andExpect(jsonPath("$", hasSize(1)))
			.andExpect(jsonPath("$[0].type").value("NOTICE"))
			.andExpect(jsonPath("$[0].id").value("1"))
			.andExpect(jsonPath("$[0].title").value("고래 장학금"))
			.andExpect(jsonPath("$[0].url")
				.value("https://www.ut.ac.kr/cop/bbs/BBSMSTR_000000000060/selectBoardArticle.do?nttId=1"))
			.andExpect(jsonPath("$[0].deadline").value(TODAY.toString()))
			.andExpect(jsonPath("$[0].targetUnknown").value(false));
	}

	@Test
	void 꿀팁도_찾는다() throws Exception {
		// 꿀팁은 서버가 켜질 때 원본 파일에서 들어온다. 어느 꿀팁에도 낱말이 없으니 전부 똑같이 가깝다
		search("아무 말", "").andExpect(jsonPath("$", hasSize(5)))
			.andExpect(jsonPath("$[0].type").value("TIP"))
			.andExpect(jsonPath("$[0].targetUnknown").value(false));
	}

	@Test
	void 마감이_지났거나_대상이_아닌_공지는_뺀다() throws Exception {
		save(1, "고래 1", "신청기간: ~ " + TODAY.minusDays(1));
		save(2, "고래 2", "신청대상: 휴학생");
		save(3, "고래 3", "신청대상: 4학년 재학생");
		save(4, "고래 4", "신청대상: 2학년 재학생");

		search("고래", ", \"status\": \"ENROLLED\", \"grade\": 2").andExpect(jsonPath("$[*].id", contains("4")));
	}

	@Test
	void 대상을_모르는_공지는_빼지_않고_알려_준다() throws Exception {
		save(1, "고래", "자세한 내용은 첨부파일 참고");

		search("고래", ", \"status\": \"ON_LEAVE\"").andExpect(jsonPath("$[0].id").value("1"))
			.andExpect(jsonPath("$[0].targetUnknown").value(true));
	}

	@Test
	void 학과_공지는_그_학과_학생이나_학과_이름을_쓴_질문에만_준다() throws Exception {
		noticeRepository.save(new Notice(1, NoticeBoard.DEPT_437, "고래", "경영학과", TODAY, null, null, "", List.of()));

		search("고래", "").andExpect(jsonPath("$", hasSize(0)));
		search("고래", ", \"department\": \"융합경영학과\"").andExpect(jsonPath("$", hasSize(0)));
		search("고래", ", \"department\": \"경영 학과\"").andExpect(jsonPath("$[*].id", contains("1")));
		search("경영학과 고래", "").andExpect(jsonPath("$[*].id", contains("1")));
	}

	@Test
	void 많아도_다섯_개만_준다() throws Exception {
		for (int id = 1; id <= 7; id++) {
			save(id, "고래 " + id, "내용");
		}
		search("고래", "").andExpect(jsonPath("$", hasSize(5)));
	}

	@Test
	void 가까운_자료가_없으면_빈_목록을_준다() throws Exception {
		save(1, "고래", "내용");
		search("기린", "").andExpect(status().isOk()).andExpect(jsonPath("$", hasSize(0)));
	}

	@Test
	void 학생이_쓰는_말을_학교_공지에_쓰는_말로_바꿔_찾는다() throws Exception {
		embedded.clear();
		search("겨울방학 기숙사 신청은?", "");
		assertThat(embedded).contains("동계 생활관 모집은?");
	}

	@Test
	void 질문의_주제를_모두_담은_공지를_앞세운다() throws Exception {
		noticeRepository.save(new Notice(1, NoticeBoard.GENERAL, "고래 안내", "부서", TODAY, null, null, "", List.of()));
		noticeRepository.save(new Notice(2, NoticeBoard.DORMITORY, "고래 퇴거 안내", "부서", TODAY, null, null, "", List.of()));

		search("고래 기숙사 방 언제 빼야 해?", "").andExpect(jsonPath("$[*].id", contains("2", "1")));
	}

	@Test
	void 이미_읽은_자료는_AI에_다시_보내지_않는다() throws Exception {
		save(1, "고래", "내용");
		search("고래", "");
		embedded.clear();

		save(2, "고래 새 글", "내용");
		search("고래", "");

		assertThat(embedded).hasSize(2).anyMatch(text -> text.contains("고래 새 글")).contains("고래");
	}

	@Test
	void 잘못된_질문은_400_AI가_꺼져_있으면_503이다() throws Exception {
		search(" ", "").andExpect(status().isBadRequest());
		search("가".repeat(201), "").andExpect(status().isBadRequest());
		broken = true;
		search("고래", "").andExpect(status().isServiceUnavailable());
	}

	private void save(long id, String title, String content) {
		noticeRepository.save(new Notice(id, NoticeBoard.SCHOLARSHIP, title, "장학팀", TODAY, null, null,
				content.replaceAll("(\\d{4})-(\\d{2})-(\\d{2})", "$1.$2.$3"), List.of()));
	}

	private ResultActions search(String question, String student) throws Exception {
		return mockMvc.perform(post("/api/search").contentType(MediaType.APPLICATION_JSON)
			.content("{\"question\": \"" + question + "\"" + student + "}"));
	}

	private static HttpServer startAi() {
		try {
			HttpServer server = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
			server.createContext("/api/embed", SearchApiTest::answer);
			server.start();
			return server;
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}

	private static void answer(HttpExchange exchange) throws IOException {
		List<float[]> vectors = new ArrayList<>();
		for (JsonNode text : JSON.readTree(exchange.getRequestBody().readAllBytes()).get("input")) {
			embedded.add(text.asString());
			float[] vector = new float[WORDS.size() + 1];
			int word = 0;
			while (word < WORDS.size() && !text.asString().contains(WORDS.get(word))) {
				word++;
			}
			vector[word] = 1;
			vectors.add(vector);
		}
		byte[] body = JSON.writeValueAsBytes(Map.of("embeddings", vectors));
		exchange.getResponseHeaders().add("Content-Type", "application/json");
		exchange.sendResponseHeaders(broken ? 500 : 200, body.length);
		exchange.getResponseBody().write(body);
		exchange.close();
	}

}
