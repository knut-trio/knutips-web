package com.knutips.chat;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.lessThanOrEqualTo;
import static org.hamcrest.Matchers.startsWith;
import static org.junit.jupiter.api.Assertions.assertTimeoutPreemptively;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.asyncDispatch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse.BodyHandlers;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import com.knutips.TestcontainersConfiguration;
import com.knutips.notice.Notice;
import com.knutips.notice.NoticeBoard;
import com.knutips.notice.NoticeRepository;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

// AI 대신 정해 둔 답을 주는 작은 서버를 켠다. 실제 AI 의 답은 시험하지 않는다
@Import(TestcontainersConfiguration.class)
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@AutoConfigureMockMvc
class ChatApiTest {

	static final LocalDate TODAY = LocalDate.now(ZoneId.of("Asia/Seoul"));

	static final List<String> WORDS = List.of("고래", "낙타", "기린");

	static final JsonMapper JSON = new JsonMapper();

	static final HttpServer ai = startAi();

	static final List<String> asked = new CopyOnWriteArrayList<>();

	static volatile String reply;

	// 답을 다시 읽은 AI 의 판정
	static volatile String verdict;

	static volatile boolean broken;

	// AI 는 이것이 열릴 때까지 답하지 않는다
	static volatile CountDownLatch gate = new CountDownLatch(0);

	@LocalServerPort
	int port;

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
		asked.clear();
		verdict = "{\"ok\": true}";
		broken = false;
		gate = new CountDownLatch(0);
	}

	@AfterAll
	static void stop() {
		ai.stop(0);
	}

	@Test
	void 자료로_답하고_쓴_자료의_링크를_준다() throws Exception {
		save(1, "고래 장학금", "신청대상: 재학생\n신청기간: 2099. 1. 4. ~ 1. 18.");
		save(2, "고래 특강", "신청대상: 재학생");
		reply = """
				{"answer": "1월 18일까지 신청해요.", "sources": [%d]}""";

		ask("고래").andExpect(status().isOk())
			.andExpect(jsonPath("$.status").value("ANSWERED"))
			.andExpect(jsonPath("$.answer").value("1월 18일까지 신청해요."))
			.andExpect(jsonPath("$.sources", hasSize(1)))
			.andExpect(jsonPath("$.sources[0].title").value("고래 장학금"))
			.andExpect(jsonPath("$.sources[0].url").isNotEmpty());
		assertThat(asked.getFirst()).contains("오늘: " + TODAY, "신청 마감일: 2099-01-18", "질문: 고래");
	}

	@Test
	void 학생_정보를_AI_에_알려_준다() throws Exception {
		save(1, "고래 장학금", "신청대상: 재학생");
		reply = """
				{"answer": "고래 장학금이 있어요.", "sources": [%d]}""";

		mockMvc.perform(post("/api/chat").contentType(MediaType.APPLICATION_JSON).content("""
				{"question": "고래", "status": "ENROLLED", "grade": 3, "department": "컴퓨터공학과", "entryYear": 2023}"""))
			.andExpect(status().isOk());
		assertThat(asked.getFirst()).contains("학생 정보: 재학생, 3학년, 컴퓨터공학과, 2023학번\n질문: 고래");
	}

	@Test
	void 대상을_모르는_공지로_답하면_원문을_보라고_알려_준다() throws Exception {
		save(1, "고래 장학금", "자세한 내용은 첨부 참고");
		reply = """
				{"answer": "고래 장학금이 있어요.", "sources": [%d]}""";

		ask("고래").andExpect(jsonPath("$.answer").value("고래 장학금이 있어요.\n신청 대상은 원문에서 확인해 주세요."));
	}

	@ParameterizedTest
	@ValueSource(strings = { """
			{"answer": "1월 19일까지 신청해요.", "sources": [%d]}""", """
			{"answer": "신청할 수 있어요.", "sources": [9]}""", """
			{"answer": "", "sources": [%d]}""", "{\"answer\": \"신청" })
	void 믿을_수_없는_답은_버리고_찾은_자료만_준다(String untrusted) throws Exception {
		save(1, "고래 장학금", "신청대상: 재학생\n신청기간: 2099. 1. 4. ~ 1. 18.");
		reply = untrusted;

		ask("고래").andExpect(status().isOk())
			.andExpect(jsonPath("$.status").value("LINKS_ONLY"))
			.andExpect(jsonPath("$.answer").value("정확한 답을 확인하지 못해서 관련 있어 보이는 자료를 모았어요."))
			.andExpect(jsonPath("$.sources[0].title").value("고래 장학금"));
	}

	@ParameterizedTest
	@ValueSource(strings = { "{\"ok\": false}", "{\"o" })
	void 다시_읽어_보고_질문과_맞지_않는_답은_버린다(String failed) throws Exception {
		save(1, "고래 장학금", "신청대상: 재학생\n식당은 5,000원");
		reply = """
				{"answer": "장학금은 5,000원이에요.", "sources": [%d]}""";
		verdict = failed;

		ask("고래 장학금 얼마야?").andExpect(jsonPath("$.status").value("LINKS_ONLY"));
		assertThat(asked.getLast()).contains("질문: 고래 장학금 얼마야?", "답변: 장학금은 5,000원이에요.");
	}

	@Test
	void 답을_쓸_때_본_자료를_모두_보고_다시_읽는다() throws Exception {
		save(1, "고래 장학금", "신청대상: 재학생");
		save(2, "고래 특강", "평일에만 열려요");
		reply = """
				{"answer": "고래 장학금은 평일에만 신청해요.", "sources": [%d]}""";

		ask("고래").andExpect(jsonPath("$.sources", hasSize(1)));
		assertThat(asked.getLast()).contains("답변: ", "고래 장학금", "평일에만 열려요");
	}

	@Test
	void 자료에_답이_없으면_찾지_못했다고_한다() throws Exception {
		save(1, "고래 장학금", "내용");
		reply = """
				{"needsSource": true, "answer": "관련 내용이 없어요.", "sources": []}""";

		ask("고래").andExpect(jsonPath("$.status").value("NOT_FOUND")).andExpect(jsonPath("$.sources", hasSize(0)));
	}

	@Test
	void 답을_만드는_과정을_한_줄씩_보내고_마지막에_답을_준다() throws Exception {
		save(1, "고래 장학금", "신청대상: 재학생");
		reply = """
				{"answer": "고래 장학금이 있어요.", "sources": [%d]}""";

		List<String> lines = stream("고래");
		assertThat(lines.subList(0, 3)).containsExactly("{\"step\":\"SEARCH\"}", "{\"step\":\"WRITE\"}",
				"{\"step\":\"CHECK\"}");
		assertThat(lines).hasSize(4);
		assertThat(JSON.readTree(lines.getLast()).at("/answer/status").asString()).isEqualTo("ANSWERED");
		assertThat(JSON.readTree(lines.getLast()).get("left").isInt()).isTrue();
	}

	@Test
	void 한도를_넘으면_까닭을_알려_주고_AI에_묻지_않는다() throws Exception {
		save(1, "고래 장학금", "신청대상: 재학생");
		reply = """
				{"answer": "고래 장학금이 있어요.", "sources": [%d]}""";
		String device = UUID.randomUUID().toString();
		for (int i = 0; i < 5; i++) {
			mockMvc.perform(askFrom(device)).andExpect(status().isOk());
		}
		asked.clear();
		mockMvc.perform(askFrom(device))
			.andExpect(status().isTooManyRequests())
			.andExpect(jsonPath("$.limit").value("MINUTE"))
			.andExpect(jsonPath("$.value").value(lessThanOrEqualTo(60)));
		assertThat(asked).isEmpty();
	}

	private static MockHttpServletRequestBuilder askFrom(String device) {
		return post("/api/chat").header("X-Device-Id", device)
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"question\": \"고래\"}");
	}

	// 모아 두었다가 한꺼번에 보내면 AI 가 답하기 전에는 아무 줄도 오지 않는다
	@Test
	void AI가_답을_쓰는_동안에도_과정이_먼저_도착한다() throws Exception {
		save(1, "고래 장학금", "신청대상: 재학생");
		reply = """
				{"answer": "고래 장학금이 있어요.", "sources": [%d]}""";
		CountDownLatch waiting = new CountDownLatch(1);
		gate = waiting;
		HttpRequest request = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/chat/stream"))
			.header("Content-Type", "application/json")
			.POST(HttpRequest.BodyPublishers.ofString("{\"question\": \"고래\"}"))
			.build();
		HttpClient client = HttpClient.newHttpClient();
		try {
			Iterator<String> lines = assertTimeoutPreemptively(Duration.ofSeconds(5), () -> {
				Iterator<String> arriving = client.send(request, BodyHandlers.ofLines()).body().iterator();
				assertThat(arriving.next()).contains("SEARCH");
				assertThat(arriving.next()).contains("WRITE");
				return arriving;
			});
			waiting.countDown();
			assertThat(lines.next()).contains("CHECK");
			assertThat(lines.next()).contains("ANSWERED");
		}
		finally {
			waiting.countDown();
			client.shutdownNow();
		}
	}

	@Test
	void 과정을_보내다가_AI가_꺼지면_답_없이_끝난다() throws Exception {
		save(1, "고래", "내용");
		broken = true;
		assertThat(stream("고래")).containsExactly("{\"step\":\"SEARCH\"}", "{\"step\":\"WRITE\"}");
	}

	@Test
	void 자료가_없어도_인사와_날짜_질문에는_답한다() throws Exception {
		reply = "{\"needsSource\": false, \"answer\": \"안녕하세요, 저는 누티예요. 오늘은 " + TODAY.getMonthValue() + "월 "
				+ TODAY.getDayOfMonth() + "일이에요.\"}";

		ask("안녕 기린").andExpect(jsonPath("$.status").value("TALK"))
			.andExpect(jsonPath("$.answer").value(startsWith("안녕하세요, 저는 누티예요.")))
			.andExpect(jsonPath("$.sources", hasSize(0)));
		assertThat(asked.getLast()).contains("요일", "학생의 말: 안녕 기린");
	}

	@ParameterizedTest
	@ValueSource(strings = { "{\"needsSource\": true, \"answer\": \"총장님은 누티예요.\"}",
			"{\"needsSource\": false, \"answer\": \"등록금은 200만 원이에요.\"}", "{\"needs" })
	void 자료가_없는데_학교_정보를_묻거나_지어낸_숫자가_있으면_찾지_못했다고_한다(String made) throws Exception {
		reply = made;
		ask("기린").andExpect(jsonPath("$.status").value("NOT_FOUND"));
	}

	@Test
	void AI가_고른_자료가_없어도_주제가_맞는_공지는_버리지_않는다() throws Exception {
		save(1, "고래 장학금", "자세한 내용은 첨부 참고");
		save(2, NoticeBoard.GENERAL, "고래 특강", TODAY);
		reply = """
				{"needsSource": true, "answer": "", "sources": []}""";
		ask("고래 장학금 언제야?").andExpect(jsonPath("$.status").value("LINKS_ONLY"))
			.andExpect(jsonPath("$.sources[*].id", contains("1")));
	}

	@Test
	void 줄임말의_뜻을_AI에게_알려_준다() throws Exception {
		save(1, "고래 장학금", "신청대상: 재학생");
		reply = """
				{"answer": "고래 장학금이 있어요.", "sources": [%d]}""";
		ask("고래 국장 있어?").andExpect(jsonPath("$.status").value("ANSWERED"));
		assertThat(asked).hasSize(2).allMatch(message -> message.contains("말풀이: 국장 = 국가장학금\n질문: 고래 국장 있어?"));
	}

	@Test
	void 답의_말끝을_해요로_맞춘다() throws Exception {
		save(1, "고래 장학금", "신청대상: 재학생");
		reply = """
				{"answer": "고래 장학금을 신청할 수 있습니다.", "sources": [%d]}""";
		ask("고래").andExpect(jsonPath("$.answer").value("고래 장학금을 신청할 수 있어요."));
	}

	@Test
	void 오늘_올라온_공지는_AI에_묻지_않고_날짜로_고른다() throws Exception {
		save(1, NoticeBoard.SCHOLARSHIP, "고래 장학금", TODAY);
		save(2, NoticeBoard.DORMITORY, "생활관 안내", TODAY);
		save(3, NoticeBoard.ACADEMIC, "지난 학사 안내", TODAY.minusDays(30));
		save(4, NoticeBoard.DEPT_352, "컴공 졸업작품", TODAY);

		ask("오늘 올라온 공지가 뭐야?").andExpect(jsonPath("$.status").value("NOTICES"))
			.andExpect(jsonPath("$.answer").value("오늘 올라온 공지는 2개예요."))
			.andExpect(jsonPath("$.sources[*].id", contains("2", "1")))
			.andExpect(jsonPath("$.sources[0].postedOn").value(TODAY.toString()));
		ask("오늘 장학금 공지 있어?").andExpect(jsonPath("$.sources[*].id", contains("1")));
		ask("컴퓨터공학과 최근 공지 알려줘").andExpect(jsonPath("$.sources[*].id", contains("4")));
		ask("최근 공지 보여줘").andExpect(jsonPath("$.sources[*].id", contains("2", "1", "3")));
		ask("오늘 학사 공지 있나요?").andExpect(jsonPath("$.answer").value(startsWith("오늘 올라온 공지는 찾지 못했어요.")))
			.andExpect(jsonPath("$.sources[*].id", contains("3")));
		assertThat(asked).isEmpty();
	}

	@Test
	void 모은_공지가_없으면_없다고_하고_주제가_있는_질문은_뜻으로_찾는다() throws Exception {
		ask("오늘 공지 뭐야").andExpect(jsonPath("$.answer").value("아직 모아 둔 공지가 없어요."));
		save(1, "고래 장학금", "신청대상: 재학생");
		reply = """
				{"answer": "고래 장학금이 있어요.", "sources": [%d]}""";
		ask("최근 고래 공지 알려줘").andExpect(jsonPath("$.status").value("ANSWERED"));
	}

	@Test
	void 잘못된_질문은_400_AI가_꺼져_있으면_503이다() throws Exception {
		ask(" ").andExpect(status().isBadRequest());
		save(1, "고래", "내용");
		broken = true;
		ask("고래").andExpect(status().isServiceUnavailable());
	}

	private void save(long id, NoticeBoard board, String title, LocalDate postedOn) {
		noticeRepository.save(new Notice(id, board, title, "부서", postedOn, null, null, "내용", List.of()));
	}

	private void save(long id, String title, String content) {
		noticeRepository.save(new Notice(id, NoticeBoard.SCHOLARSHIP, title, "장학팀", TODAY, null, null, content, List.of()));
	}

	private ResultActions ask(String question) throws Exception {
		return mockMvc.perform(post("/api/chat").contentType(MediaType.APPLICATION_JSON)
			.content("{\"question\": \"" + question + "\"}"));
	}

	private List<String> stream(String question) throws Exception {
		MvcResult started = mockMvc
			.perform(post("/api/chat/stream").contentType(MediaType.APPLICATION_JSON)
				.content("{\"question\": \"" + question + "\"}"))
			.andReturn();
		return mockMvc.perform(asyncDispatch(started))
			.andExpect(status().isOk())
			.andReturn()
			.getResponse()
			.getContentAsString(StandardCharsets.UTF_8)
			.lines()
			.toList();
	}

	private static HttpServer startAi() {
		try {
			HttpServer server = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
			server.createContext("/api/embed", ChatApiTest::embed);
			server.createContext("/api/chat", ChatApiTest::chat);
			server.start();
			return server;
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}

	private static void embed(HttpExchange exchange) throws IOException {
		List<float[]> vectors = new ArrayList<>();
		for (JsonNode text : JSON.readTree(exchange.getRequestBody().readAllBytes()).get("input")) {
			float[] vector = new float[WORDS.size() + 1];
			int word = 0;
			while (word < WORDS.size() && !text.asString().contains(WORDS.get(word))) {
				word++;
			}
			vector[word] = 1;
			vectors.add(vector);
		}
		respond(exchange, 200, Map.of("embeddings", vectors));
	}

	// "고래 장학금"이 몇 번째 자료로 왔는지 보고 그 번호로 답한다
	private static void chat(HttpExchange exchange) throws IOException {
		String message = JSON.readTree(exchange.getRequestBody().readAllBytes()).at("/messages/1/content").asString();
		asked.add(message);
		try {
			// 시험이 실패해도 끝없이 기다리지 않는다
			gate.await(10, TimeUnit.SECONDS);
		}
		catch (InterruptedException e) {
			Thread.currentThread().interrupt();
		}
		if (message.contains("\n답변: ")) {
			respond(exchange, 200, Map.of("message", Map.of("role", "assistant", "content", verdict)));
			return;
		}
		String number = message.replaceAll("(?s).*\\[자료 (\\d+)]\n학교 공지\\([^)]*\\): 고래 장학금.*", "$1");
		respond(exchange, broken ? 500 : 200,
				Map.of("message", Map.of("role", "assistant", "content", String.valueOf(reply).replace("%d", number))));
	}

	private static void respond(HttpExchange exchange, int status, Object answer) throws IOException {
		byte[] body = JSON.writeValueAsBytes(answer);
		exchange.getResponseHeaders().add("Content-Type", "application/json");
		exchange.sendResponseHeaders(status, body.length);
		exchange.getResponseBody().write(body);
		exchange.close();
	}

}
