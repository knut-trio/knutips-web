package com.knutips.notice;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasItems;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.core.io.ClassPathResource;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import com.knutips.TestcontainersConfiguration;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

// 학교 홈페이지 대신 이 컴퓨터에 작은 서버를 켜고 모은다. 시험이 학교 서버에 요청하지 않는다
@Import(TestcontainersConfiguration.class)
@SpringBootTest
@AutoConfigureMockMvc
class NoticeCollectorTest {

	static final HttpServer school = startSchool();

	// 게시판마다 첫 쪽에 글이 두 개씩 있다. 둘째 쪽은 학사 게시판에만 두 개 있고 나머지는 비어 있다
	static final int ALL = NoticeBoard.values().length * 2 + 2;

	static final List<String> requests = new CopyOnWriteArrayList<>();

	static volatile String broken = "없음";

	// 서버가 켜지는 동안 학교에 보낸 요청 수. 첫 시험이 기록을 지우기 전에 적어 둔다
	static Integer requestsOnStart;

	@Autowired
	NoticeCollector collector;

	@Autowired
	NoticeRepository noticeRepository;

	@Autowired
	MockMvc mockMvc;

	@DynamicPropertySource
	static void properties(DynamicPropertyRegistry registry) {
		registry.add("knutips.notices.base-url", () -> "http://localhost:" + school.getAddress().getPort());
		registry.add("knutips.notices.delay", () -> "0s");
	}

	@BeforeEach
	void reset() {
		if (requestsOnStart == null) {
			requestsOnStart = requests.size();
		}
		noticeRepository.deleteAll();
		requests.clear();
		broken = "없음";
	}

	@AfterAll
	static void stop() {
		school.stop(0);
	}

	@Test
	void 켜기만_해서는_모으지_않는다() {
		assertThat(requestsOnStart).isZero();
	}

	@Test
	void 모든_게시판의_글을_저장하고_다시_모을_때는_새_글만_연다() {
		collector.collect();

		// 게시판마다 글 번호 끝이 다르다. 예: 학사(0055)는 1010055, 1020055
		assertThat(noticeRepository.count()).isEqualTo(ALL);
		assertThat(noticeRepository.findById(1010060L).orElseThrow().getBoard()).isEqualTo(NoticeBoard.SCHOLARSHIP);
		assertThat(noticeRepository.findById(1010141L).orElseThrow().getBoard()).isEqualTo(NoticeBoard.DORMITORY);
		assertThat(noticeRepository.findById(1011156L).orElseThrow().getBoard()).isEqualTo(NoticeBoard.DEPT_1156);
		assertThat(noticeRepository.findById(2010055L).orElseThrow().getBoard()).isEqualTo(NoticeBoard.ACADEMIC);

		noticeRepository.deleteById(1020059L);
		requests.clear();
		collector.collect();

		assertThat(requests).filteredOn(request -> request.contains("selectBoardArticle"))
			.containsExactly("/cop/bbs/BBSMSTR_000000000059/selectBoardArticle.do?nttId=1020059");
		assertThat(noticeRepository.count()).isEqualTo(ALL);
	}

	@Test
	void 글이나_게시판_하나를_못_읽어도_나머지는_저장한다() {
		broken = "nttId=1010055";
		collector.collect();
		assertThat(noticeRepository.count()).isEqualTo(ALL - 1);

		noticeRepository.deleteAll();
		broken = "0055/selectBoardList";
		collector.collect();
		assertThat(noticeRepository.count()).isEqualTo(ALL - 4);
	}

	@Test
	void 목록은_게시판별로_고를_수_있고_원문_링크를_준다() throws Exception {
		collector.collect();

		mockMvc.perform(get("/api/notices")).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(100));
		mockMvc.perform(get("/api/notices").param("board", "SCHOLARSHIP"))
			.andExpect(jsonPath("$.length()").value(2))
			.andExpect(jsonPath("$[0].id").value(1020060))
			.andExpect(jsonPath("$[0].board").value("SCHOLARSHIP"))
			.andExpect(jsonPath("$[0].title").value("조기졸업 & 신청 안내"))
			.andExpect(jsonPath("$[0].department").value("학사관리과"))
			.andExpect(jsonPath("$[0].postedOn").value("2026-12-21"))
			.andExpect(jsonPath("$[0].endsOn").value("2027-02-05"))
			.andExpect(jsonPath("$[0].attachments[1]").value("붙임2. 졸업요건.hwp"))
			.andExpect(jsonPath("$[0].url").value("http://localhost:" + school.getAddress().getPort()
					+ "/cop/bbs/BBSMSTR_000000000060/selectBoardArticle.do?nttId=1020060"))
			.andExpect(jsonPath("$[0].labels.deadline").value("2027-02-05"))
			.andExpect(jsonPath("$[0].labels.statuses[0]").value("ENROLLED"))
			.andExpect(jsonPath("$[0].labels.grades[0]").value(4))
			// 글 전체는 옮기지 않고 원문 링크로 보낸다
			.andExpect(jsonPath("$[0].content").doesNotExist());
		mockMvc.perform(get("/api/notices/departments"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$", hasItems("컴퓨터공학과", "드론공학전공", "철도인공지능전공", "자유전공학부")));
		mockMvc.perform(get("/api/notices").param("board", "none")).andExpect(status().isBadRequest());
	}

	private static HttpServer startSchool() {
		try {
			HttpServer server = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
			server.createContext("/", NoticeCollectorTest::answer);
			server.start();
			return server;
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}

	private static void answer(HttpExchange exchange) throws IOException {
		// 실제 학교 서버는 프로그램 이름에 collector 가 있으면 답 없이 연결을 끊는다
		if (exchange.getRequestHeaders().getFirst("User-Agent").contains("collector")) {
			exchange.close();
			return;
		}
		String uri = exchange.getRequestURI().toString();
		requests.add(uri);
		String board = uri.replaceAll(".*BBSMSTR_\\d{8}(\\d{4}).*", "$1");
		boolean second = uri.contains("pageIndex=2");
		String file = !uri.contains("selectBoardList") ? "article.html"
				: second && !board.equals("0055") ? "empty-list.html" : "list.html";
		String html = new ClassPathResource("notice/" + file).getContentAsString(StandardCharsets.UTF_8)
			.replaceAll("(nttId=|value=\")10([12])", "$1" + (second ? "20" : "10") + "$2" + board)
			// 올린 지 1년이 넘으면 모으지 않아서 언제 시험해도 새 글로 만든다
			.replaceAll("(class=\"date\">)[\\d-]+", "$1" + LocalDate.now());
		byte[] body = uri.contains(broken) ? "<h1>점검 중</h1>".getBytes() : html.getBytes();
		exchange.getResponseHeaders().add("Content-Type", "text/html;charset=utf-8");
		exchange.sendResponseHeaders(200, body.length);
		exchange.getResponseBody().write(body);
		exchange.close();
	}

}
