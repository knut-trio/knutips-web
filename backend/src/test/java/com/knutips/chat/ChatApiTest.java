package com.knutips.chat;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.lessThanOrEqualTo;
import static org.hamcrest.Matchers.not;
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
import com.knutips.tip.Tip;
import com.knutips.tip.TipDetail;
import com.knutips.tip.TipRepository;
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

	// 첫 답이 버려진 뒤 다시 쓴 답. 없으면 처음과 같은 답을 쓴다
	static volatile String secondReply;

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
	TipRepository tipRepository;

	@Autowired
	MockMvc mockMvc;

	@DynamicPropertySource
	static void properties(DynamicPropertyRegistry registry) {
		registry.add("knutips.ai.base-url", () -> "http://localhost:" + ai.getAddress().getPort());
	}

	@BeforeEach
	void reset() {
		noticeRepository.deleteAll();
		tipRepository.deleteAll();
		asked.clear();
		secondReply = null;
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
	void 무엇인지_말하지_않고_꿀팁을_물으면_관심_주제에서_골라_준다() throws Exception {
		tipRepository.save(tip("test-food", "food", "고래 빵집"));
		tipRepository.save(tip("test-dorm", "dorm", "고래 기숙사"));

		String body = "{\"question\": \"오늘의 꿀팁 알려줘\", \"interests\": [\"dorm\"]}";
		mockMvc.perform(post("/api/chat").contentType(MediaType.APPLICATION_JSON).content(body))
			.andExpect(jsonPath("$.status").value("ANSWERED"))
			.andExpect(jsonPath("$.sources[*].id", contains("test-dorm")));
		ask("꿀팁 있어?").andExpect(jsonPath("$.sources[*].id", containsInAnyOrder("test-food", "test-dorm")));
		assertThat(asked).isEmpty();

		ask("고래 꿀팁 알려줘").andExpect(status().isOk());
		assertThat(asked).isNotEmpty();
	}

	@Test
	void 신청_기간이_여러_번이면_답에_빠진_기간도_보여_준다() throws Exception {
		save(1, "고래 장학금", "신청대상: 재학생\n1차 신청기간: 2099. 1. 4. ~ 1. 18.\n2차 신청기간: 2099. 2. 1. ~ 2. 5.");
		reply = """
				{"answer": "2차는 2월 5일까지 신청해요.", "sources": [%d]}""";

		ask("고래 장학금 어떻게 신청해?").andExpect(jsonPath("$.answer")
			.value("2차는 2월 5일까지 신청해요.\n신청 기간은 이렇게 나뉘어요.\n1차: 1월 4일 ~ 1월 18일\n2차: 2월 1일 ~ 2월 5일"));
	}

	@Test
	void 답을_믿을_수_없으면_한_번_더_쓰게_한다() throws Exception {
		save(1, "고래 장학금", "신청대상: 재학생\n신청기간: 2099. 1. 4. ~ 1. 18.");
		reply = """
				{"answer": "90일쯤 남았어요.", "sources": [%d]}""";
		secondReply = """
				{"answer": "1월 18일까지예요.", "sources": [%d]}""";

		ask("고래 장학금 언제까지야?").andExpect(jsonPath("$.status").value("ANSWERED"))
			.andExpect(jsonPath("$.answer").value("1월 18일까지예요."));

		secondReply = """
				{"answer": "80일쯤 남았어요.", "sources": [%d]}""";
		ask("고래 장학금 언제까지야?").andExpect(jsonPath("$.status").value("LINKS_ONLY"));
		secondReply = """
				{"answer": "잘 모르겠어요.", "sources": []}""";
		ask("고래 장학금 언제까지야?").andExpect(jsonPath("$.status").value("LINKS_ONLY"));
	}

	@Test
	void 주제_없이_추천해_달라고_하면_공지와_꿀팁을_골라_준다() throws Exception {
		save(1, "고래 장학금", "신청대상: 재학생\n신청기간: 2099. 1. 4. ~ 1. 18.");
		tipRepository.save(tip("test-food", "food", "고래 빵집"));
		reply = """
				{"kind": "RECOMMEND", "topic": "", "answer": ""}""";

		ask("내가 도움될만한 것 찾아줘").andExpect(jsonPath("$.status").value("ANSWERED"))
			.andExpect(jsonPath("$.answer").value(startsWith("지금 챙기면 좋은")))
			.andExpect(jsonPath("$.sources[*].id", contains("1", "test-food")));

		noticeRepository.deleteAll();
		tipRepository.deleteAll();
		ask("내가 도움될만한 것 찾아줘").andExpect(jsonPath("$.status").value("NOT_FOUND"));
	}

	@Test
	void 자료에_없으면_무엇이_없는지_말하고_확인할_곳을_알려_준다() throws Exception {
		reply = """
				{"kind": "SCHOOL", "topic": "기린 동상", "answer": ""}""";
		ask("기린 동상은 어디야?").andExpect(jsonPath("$.status").value("NOT_FOUND"))
			.andExpect(jsonPath("$.answer").value(startsWith("‘기린 동상’에 대한 내용은 아직 모아 둔 자료에 없어요.")));
		reply = """
				{"kind": "LIVE", "topic": "오늘 날씨", "answer": ""}""";
		ask("오늘 날씨 어때?").andExpect(jsonPath("$.answer").value(startsWith("저는 실시간 정보를 볼 수 없어서")));
		reply = """
				{"kind": "SCHOOL", "topic": "동상은 정문에 있음", "answer": ""}""";
		ask("기린 동상은 어디야?").andExpect(jsonPath("$.answer").value(startsWith("모아 둔 꿀팁과 공지에서 찾지 못했어요.")));
	}

	@ParameterizedTest
	@ValueSource(strings = { "자료에는 고래에 대한 내용만 있어서 알 수 없어요.", "제공된 자료에는 기린에 대한 공지가 없어요. 다만 고래 장학금이 있어요.",
			"자료에는 기린이 있는지 언급되어 있지 않아요." })
	void 자료에_없다는_말뿐인_답은_쓰지_않는다(String written) throws Exception {
		save(1, NoticeBoard.GENERAL, "고래 특강", TODAY);
		reply = "{\"answer\": \"" + written + "\", \"sources\": [1], \"kind\": \"SCHOOL\", \"topic\": \"고래 기린\"}";

		ask("고래 기린 있어?").andExpect(jsonPath("$.status").value("NOT_FOUND"))
			.andExpect(jsonPath("$.answer").value(startsWith("‘고래 기린’에 대한 내용은")));
	}

	@Test
	void 이어서_물으면_앞선_질문으로_자료를_찾는다() throws Exception {
		save(1, "고래 장학금", "신청대상: 재학생\n신청기간: 2099. 1. 4. ~ 1. 18.");
		reply = """
				{"answer": "1월 18일까지 신청해요.", "sources": [%d]}""";

		follow("고래가 뭐야?", "그거 언제까지 신청해?").andExpect(jsonPath("$.status").value("ANSWERED"))
			.andExpect(jsonPath("$.sources[0].title").value("고래 장학금"));
		assertThat(asked.getFirst()).contains("앞선 질문: 고래가 뭐야?\n질문: 그거 언제까지 신청해?", "일 남음, 아직 마감되지 않음)");
	}

	@Test
	void 새로운_주제를_물으면_앞선_질문을_보지_않는다() throws Exception {
		save(1, "고래 장학금", "신청대상: 재학생");
		reply = """
				{"answer": "고래 장학금이 있어요.", "sources": [%d]}""";

		follow("낙타가 뭐야?", "고래 장학금 알려줘").andExpect(status().isOk());
		follow("낙타가 뭐야?", "그럼 고래 장학금은?").andExpect(status().isOk());
		assertThat(asked).isNotEmpty().noneMatch(message -> message.contains("앞선 질문"));
	}

	@Test
	void 우리_학과_공지는_내_정보의_학과에서_찾는다() throws Exception {
		save(1, NoticeBoard.ACADEMIC, "학사 안내", TODAY);
		save(2, NoticeBoard.DEPT_352, "졸업작품", TODAY.minusDays(90));

		askAs("컴퓨터공학과", "우리 학과 공지 알려줘").andExpect(jsonPath("$.sources[*].id", contains("2")));
		ask("우리 과 공지 있어?").andExpect(jsonPath("$.answer").value("내 정보에 학과를 넣으면 우리 학과 공지를 보여 드릴게요."));
		assertThat(asked).isEmpty();
	}

	@ParameterizedTest
	@ValueSource(strings = { "나 뭐부터 챙겨야 해?", "오늘 뭐 해야 해?", "이번 주 뭐 챙길까?", "뭘 먼저 하면 좋을까?" })
	void 무엇을_챙길지_물으면_마감이_가까운_공지를_준다(String question) throws Exception {
		save(1, "먼 공지", "신청대상: 재학생\n신청기간: 2099. 1. 4. ~ 2099. 1. 18.");
		save(2, "가까운 공지", "신청대상: 재학생\n신청기간: 2098. 1. 4. ~ 2098. 1. 18.");

		ask(question).andExpect(jsonPath("$.status").value("NOTICES"))
			.andExpect(jsonPath("$.answer").value("마감이 가까운 공지부터 골랐어요."))
			.andExpect(jsonPath("$.sources[*].id", contains("2", "1")));
		assertThat(asked).isEmpty();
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
				{"kind": "SCHOOL", "answer": "관련 내용이 없어요.", "sources": []}""";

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
		reply = "{\"kind\": \"TALK\", \"answer\": \"안녕하세요, 저는 누티예요. 오늘은 " + TODAY.getMonthValue() + "월 "
				+ TODAY.getDayOfMonth() + "일이에요.\"}";

		ask("안녕 기린").andExpect(jsonPath("$.status").value("TALK"))
			.andExpect(jsonPath("$.answer").value(startsWith("안녕하세요, 저는 누티예요.")))
			.andExpect(jsonPath("$.sources", hasSize(0)));
		assertThat(asked.getLast()).contains("요일", "학생의 말: 안녕 기린");
	}

	@ParameterizedTest
	@ValueSource(strings = { "안녕 내가 누구야", "내가 누구냐고 너 말고", "나 누군지 알아?", "내 관심사, 학번, 학년 뭔데", "내 학과가 뭐야?", "내 정보 알려줘", "제 관심사 기억해요?" })
	void 내가_누구인지_물으면_AI에_묻지_않고_넣은_정보를_그대로_보여_준다(String question) throws Exception {
		mockMvc.perform(post("/api/chat").contentType(MediaType.APPLICATION_JSON).content("""
				{"question": "%s", "status": "ENROLLED", "grade": 3, "department": "컴퓨터공학과",
				"entryYear": 2021, "interests": ["scholar", "dorm"]}""".formatted(question)))
			.andExpect(jsonPath("$.status").value("TALK"))
			.andExpect(jsonPath("$.answer").value("제가 아는 내용이에요.\n학교 정보: 재학생, 3학년, 컴퓨터공학과, 21학번\n관심사: 장학금, 기숙사\n바뀐 것이 있으면 프로필에서 고쳐 주세요."));
		ask(question).andExpect(jsonPath("$.answer").value(startsWith("아직 넣은 정보가 없어서")));
		assertThat(asked).isEmpty();
	}

	@ParameterizedTest
	@ValueSource(strings = { "내 학과 공지 알려줘", "내 학번 어디서 확인해?", "총장님이 누구야?", "너 누구야?" })
	void 내_정보를_묻는_말이_아니면_AI가_답한다(String question) throws Exception {
		reply = "{\"kind\": \"TALK\", \"answer\": \"저는 누티예요.\"}";
		ask(question).andExpect(jsonPath("$.answer").value(not(startsWith("아직 넣은 정보가"))));
	}

	@Test
	void 일상_대화를_반말로_쓰면_한_번_더_쓰게_한다() throws Exception {
		reply = "{\"kind\": \"TALK\", \"answer\": \"정말 수고했어. 차 한 잔 어때?\"}";
		secondReply = "{\"kind\": \"TALK\", \"answer\": \"정말 수고했어요.\"}";
		ask("기린 지친다").andExpect(jsonPath("$.answer").value("정말 수고했어요."));

		secondReply = "{\"kind";
		ask("기린 지친다").andExpect(jsonPath("$.answer").value("정말 수고했어. 차 한 잔 어때?"));
	}

	@Test
	void 일상_대화에서도_학생_정보와_관심사를_안다() throws Exception {
		reply = "{\"kind\": \"TALK\", \"answer\": \"컴퓨터공학과 3학년, 23학번이고 장학금에 관심이 많아요.\"}";
		mockMvc.perform(post("/api/chat").contentType(MediaType.APPLICATION_JSON).content("""
				{"question": "나 요즘 고민이야", "status": "ENROLLED", "grade": 3, "department": "컴퓨터공학과",
				"entryYear": 2023, "interests": ["scholar", "dorm", "모르는 관심사"]}"""))
			.andExpect(jsonPath("$.status").value("TALK"))
			.andExpect(jsonPath("$.answer").value("컴퓨터공학과 3학년, 23학번이고 장학금에 관심이 많아요."));
		assertThat(asked.getLast()).contains("학생 정보: 재학생, 3학년, 컴퓨터공학과, 2023학번(23학번)\n관심사: 장학금, 기숙사\n학생의 말: 나 요즘 고민이야")
			.doesNotContain("모르는 관심사");
	}

	@ParameterizedTest
	@ValueSource(strings = { "{\"kind\": \"SCHOOL\", \"answer\": \"총장님은 누티예요.\"}",
			"{\"kind\": \"TALK\", \"answer\": \"등록금은 200만 원이에요.\"}", "{\"needs" })
	void 자료가_없는데_학교_정보를_묻거나_지어낸_숫자가_있으면_찾지_못했다고_한다(String made) throws Exception {
		reply = made;
		ask("기린").andExpect(jsonPath("$.status").value("NOT_FOUND"));
	}

	@Test
	void AI가_고른_자료가_없어도_주제가_맞는_공지는_버리지_않는다() throws Exception {
		save(1, "고래 장학금", "자세한 내용은 첨부 참고");
		save(2, NoticeBoard.GENERAL, "고래 특강", TODAY);
		reply = """
				{"kind": "SCHOOL", "answer": "", "sources": []}""";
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

	private static Tip tip(String id, String categoryId, String title) {
		return new Tip(id, 1, categoryId, "분류", null, title, new TipDetail(null, null, null, null, null, List.of(), null, null, null, null));
	}

	private void save(long id, String title, String content) {
		noticeRepository.save(new Notice(id, NoticeBoard.SCHOLARSHIP, title, "장학팀", TODAY, null, null, content, List.of()));
	}

	private ResultActions follow(String previous, String question) throws Exception {
		return mockMvc.perform(post("/api/chat").contentType(MediaType.APPLICATION_JSON)
			.content("{\"question\": \"" + question + "\", \"previous\": \"" + previous + "\"}"));
	}

	private ResultActions askAs(String department, String question) throws Exception {
		return mockMvc.perform(post("/api/chat").contentType(MediaType.APPLICATION_JSON)
			.content("{\"question\": \"" + question + "\", \"department\": \"" + department + "\"}"));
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
		String written = secondReply != null && (message.endsWith(ChatService.RETRY) || message.endsWith(ChatService.POLITE)) ? secondReply : reply;
		respond(exchange, broken ? 500 : 200,
				Map.of("message", Map.of("role", "assistant", "content", String.valueOf(written).replace("%d", number))));
	}

	private static void respond(HttpExchange exchange, int status, Object answer) throws IOException {
		byte[] body = JSON.writeValueAsBytes(answer);
		exchange.getResponseHeaders().add("Content-Type", "application/json");
		exchange.sendResponseHeaders(status, body.length);
		exchange.getResponseBody().write(body);
		exchange.close();
	}

}
