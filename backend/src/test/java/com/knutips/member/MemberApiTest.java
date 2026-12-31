package com.knutips.member;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.cookie;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import java.util.stream.IntStream;
import java.util.stream.Stream;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.RepeatedTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;

import com.knutips.TestcontainersConfiguration;
import com.nimbusds.jose.JOSEException;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.gen.RSAKeyGenerator;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import com.sun.net.httpserver.HttpServer;

import jakarta.servlet.http.Cookie;

// 구글 대신 시험용 열쇠로 서명한 로그인을 쓴다
@Import(TestcontainersConfiguration.class)
@SpringBootTest(properties = "knutips.google.client-id=our-app")
@AutoConfigureMockMvc
class MemberApiTest {

	static final RSAKey GOOGLE = newKey();

	static final RSAKey STRANGER = newKey();

	static final HttpServer google = startGoogle();

	@Autowired
	MockMvc mockMvc;

	@Autowired
	JdbcClient jdbcClient;

	@DynamicPropertySource
	static void properties(DynamicPropertyRegistry registry) {
		registry.add("knutips.google.jwk-set-uri", () -> "http://localhost:" + google.getAddress().getPort());
	}

	@BeforeEach
	void reset() {
		jdbcClient.sql("delete from member").update();
	}

	@Test
	void 처음_로그인하면_회원이_되고_정보는_비어_있다() throws Exception {
		login("111").andExpect(status().isOk())
			.andExpect(cookie().httpOnly("knutips_login", true))
			.andExpect(cookie().secure("knutips_login", true))
			.andExpect(cookie().sameSite("knutips_login", "Strict"))
			.andExpect(cookie().maxAge("knutips_login", 30 * 24 * 60 * 60))
			.andExpect(header().string("Cache-Control", "no-store"))
			.andExpect(jsonPath("$.student.department").isEmpty())
			.andExpect(jsonPath("$.interests").isEmpty())
			.andExpect(jsonPath("$.savedTips", hasSize(0)));
		assertThat(count("member")).isEqualTo(1);
	}

	@Test
	void 다른_기기에서_로그인해도_내_정보가_그대로_있다() throws Exception {
		Cookie phone = loginCookie("111");
		send(HttpMethod.PUT, "/api/me/student", phone,
				"{\"status\": \"ENROLLED\", \"grade\": 3, \"department\": \"컴퓨터공학과\", \"entryYear\": 2023}")
			.andExpect(status().isNoContent());
		send(HttpMethod.PUT, "/api/me/interests", phone, "[\"scholar\", \"dorm\", \"scholar\"]")
			.andExpect(status().isNoContent());
		send(HttpMethod.PUT, "/api/me/saved-tips/facility-01", phone, "").andExpect(status().isNoContent());

		login("111").andExpect(jsonPath("$.student.status").value("ENROLLED"))
			.andExpect(jsonPath("$.student.grade").value(3))
			.andExpect(jsonPath("$.student.department").value("컴퓨터공학과"))
			.andExpect(jsonPath("$.student.entryYear").value(2023))
			.andExpect(jsonPath("$.interests", contains("scholar", "dorm")))
			.andExpect(jsonPath("$.savedTips", contains("facility-01")));
		assertThat(count("member")).isEqualTo(1);
	}

	@Test
	void 마을과_대화를_맡기고_다른_기기에서_그대로_받는다() throws Exception {
		Cookie phone = loginCookie("111");
		me(phone).andExpect(jsonPath("$.data").isEmpty());
		send(HttpMethod.PUT, "/api/me/data/village", phone, "{\"apples\": 1}").andExpect(status().isNoContent());
		send(HttpMethod.PUT, "/api/me/data/village", phone, "{\"wear\": {}, \"apples\": 3}").andExpect(status().isNoContent());
		send(HttpMethod.PUT, "/api/me/data/chat.1", phone, "{\"id\": \"1\", \"turns\": [{\"question\": \"휴학 😀\"}]}")
			.andExpect(status().isNoContent());

		String body = login("111").andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
		// 이름의 순서도 그대로여야 화면이 달라진 것이 없다는 것을 안다
		assertThat(body).contains("\"village\":{\"wear\":{},\"apples\":3}", "\"turns\":[{\"question\":\"휴학 😀\"}]");
		me(loginCookie("222")).andExpect(jsonPath("$.data").isEmpty());

		send(HttpMethod.DELETE, "/api/me/data/chat.1", phone, "").andExpect(status().isNoContent());
		send(HttpMethod.DELETE, "/api/me/data/chat.1", phone, "").andExpect(status().isNoContent());
		me(phone).andExpect(jsonPath("$.data.length()").value(1));
	}

	@Test
	void 맡길_수_있는_이름과_크기와_개수가_정해져_있다() throws Exception {
		Cookie me = loginCookie("111");
		send(HttpMethod.PUT, "/api/me/data/anything", me, "{}").andExpect(status().isBadRequest());
		send(HttpMethod.PUT, "/api/me/data/village", me, "\"" + "가".repeat(300_000) + "\"").andExpect(status().isBadRequest());
		send(HttpMethod.PUT, "/api/me/data/village", me, "{").andExpect(status().isBadRequest());
		for (int i = 0; i < 50; i++) {
			send(HttpMethod.PUT, "/api/me/data/chat." + i, me, "{}").andExpect(status().isNoContent());
		}
		send(HttpMethod.PUT, "/api/me/data/village", me, "{}").andExpect(status().isBadRequest());
		send(HttpMethod.PUT, "/api/me/data/chat.0", me, "{}").andExpect(status().isNoContent());
	}

	@Test
	void 관심사를_하나도_안_고른_것과_아직_안_고른_것은_다르다() throws Exception {
		Cookie me = loginCookie("111");
		send(HttpMethod.PUT, "/api/me/interests", me, "[]").andExpect(status().isNoContent());
		me(me).andExpect(jsonPath("$.interests").isArray()).andExpect(jsonPath("$.interests", hasSize(0)));
	}

	@Test
	void 저장함은_나중에_저장한_꿀팁부터_준다() throws Exception {
		Cookie me = loginCookie("111");
		for (String tip : List.of("facility-01", "facility-02", "facility-01", "facility-03")) {
			send(HttpMethod.PUT, "/api/me/saved-tips/" + tip, me, "").andExpect(status().isNoContent());
		}
		me(me).andExpect(jsonPath("$.savedTips", contains("facility-03", "facility-02", "facility-01")));

		send(HttpMethod.DELETE, "/api/me/saved-tips/facility-02", me, "").andExpect(status().isNoContent());
		send(HttpMethod.DELETE, "/api/me/saved-tips/facility-02", me, "").andExpect(status().isNoContent());
		me(me).andExpect(jsonPath("$.savedTips", contains("facility-03", "facility-01")));
		send(HttpMethod.PUT, "/api/me/saved-tips/no-such-tip", me, "").andExpect(status().isNotFound());
	}

	@Test
	void 다른_회원의_정보는_섞이지_않는다() throws Exception {
		Cookie me = loginCookie("111");
		Cookie friend = loginCookie("222");
		send(HttpMethod.PUT, "/api/me/saved-tips/facility-01", me, "").andExpect(status().isNoContent());

		me(friend).andExpect(jsonPath("$.savedTips", hasSize(0)));
		send(HttpMethod.DELETE, "/api/me", friend, "").andExpect(status().isNoContent());
		me(me).andExpect(jsonPath("$.savedTips", contains("facility-01")));
	}

	@Test
	void 로그아웃하면_그_기기만_로그아웃된다() throws Exception {
		Cookie phone = loginCookie("111");
		Cookie computer = loginCookie("111");
		send(HttpMethod.DELETE, "/api/login", phone, "").andExpect(status().isNoContent())
			.andExpect(cookie().maxAge("knutips_login", 0));

		me(phone).andExpect(status().isUnauthorized());
		me(computer).andExpect(status().isOk());
		mockMvc.perform(delete("/api/login")).andExpect(status().isNoContent());
	}

	@Test
	void 탈퇴하면_모든_정보가_지워지고_모든_기기에서_로그아웃된다() throws Exception {
		Cookie phone = loginCookie("111");
		Cookie computer = loginCookie("111");
		send(HttpMethod.PUT, "/api/me/saved-tips/facility-01", phone, "").andExpect(status().isNoContent());
		send(HttpMethod.PUT, "/api/me/data/village", phone, "{}").andExpect(status().isNoContent());

		send(HttpMethod.DELETE, "/api/me", phone, "").andExpect(status().isNoContent())
			.andExpect(cookie().maxAge("knutips_login", 0));
		assertThat(List.of(count("member"), count("login_session"), count("saved_tip"), count("member_data"))).containsOnly(0);
		me(computer).andExpect(status().isUnauthorized());
	}

	@Test
	void 로그인_기간이_끝나면_다시_로그인해야_한다() throws Exception {
		Cookie me = loginCookie("111");
		jdbcClient.sql("update login_session set expires_at = '2020-01-01'").update();
		me(me).andExpect(status().isUnauthorized());

		loginCookie("111");
		assertThat(count("login_session")).isEqualTo(1);
	}

	@Test
	void 쿠키_값은_DB에_그대로_두지_않는다() throws Exception {
		Cookie me = loginCookie("111");
		assertThat(jdbcClient.sql("select token_hash from login_session").query(String.class).single())
			.hasSize(64)
			.isNotEqualTo(me.getValue());
	}

	@RepeatedTest(10)
	void 동시에_처음_로그인해도_회원은_하나다() throws Exception {
		Callable<Integer> login = () -> login("111").andReturn().getResponse().getStatus();
		try (var executor = Executors.newFixedThreadPool(8)) {
			for (var result : executor.invokeAll(IntStream.range(0, 16).mapToObj(i -> login).toList())) {
				assertThat(result.get()).isEqualTo(200);
			}
		}
		assertThat(count("member")).isEqualTo(1);
	}

	@ParameterizedTest
	@MethodSource
	void 구글이_우리_앱에_준_로그인이_아니면_막는다(String credential) throws Exception {
		loginWith(credential).andExpect(status().isUnauthorized()).andExpect(cookie().doesNotExist("knutips_login"));
		assertThat(count("member")).isZero();
	}

	static Stream<String> 구글이_우리_앱에_준_로그인이_아니면_막는다() {
		return Stream.of("아무 글", sign(STRANGER, claims("111")), sign(GOOGLE, claims("111").audience("other-app")),
				sign(GOOGLE, claims("111").issuer("https://accounts.example.com")),
				sign(GOOGLE, claims("111").expirationTime(Date.from(Instant.now().minusSeconds(3600)))),
				sign(GOOGLE, claims("111").expirationTime(null)), sign(GOOGLE, claims(null)));
	}

	@ParameterizedTest
	@CsvSource(delimiter = '|', quoteCharacter = '`', value = { "GET|/api/me|", "DELETE|/api/me|", "PUT|/api/me/student|{}", "PUT|/api/me/interests|[]",
			"PUT|/api/me/saved-tips/facility-01|", "DELETE|/api/me/saved-tips/facility-01|", "PUT|/api/me/data/village|{}", "DELETE|/api/me/data/village|" })
	void 로그인하지_않으면_401이다(String method, String path, String body) throws Exception {
		send(HttpMethod.valueOf(method), path, new Cookie("knutips_login", "made-up"), body == null ? "" : body)
			.andExpect(status().isUnauthorized());
		mockMvc.perform(MockMvcRequestBuilders.request(HttpMethod.valueOf(method), path)
			.contentType(MediaType.APPLICATION_JSON)
			.content(body == null ? "" : body)).andExpect(status().isUnauthorized());
	}

	@ParameterizedTest
	@CsvSource(delimiter = '|', quoteCharacter = '`', value = { "student|{\"grade\": 0}", "student|{\"grade\": 7}", "student|{\"entryYear\": 1900}",
			"student|{\"entryYear\": 3000}", "student|{\"status\": \"TEACHER\"}",
			"student|{\"department\": \"가나다라마바사아자차카타파하가나다라마바사아자차카타파하가나다\"}", "interests|[null]", "interests|[\" \"]" })
	void 이상한_값은_저장하지_않는다(String field, String body) throws Exception {
		send(HttpMethod.PUT, "/api/me/" + field, loginCookie("111"), body).andExpect(status().isBadRequest());
	}

	@Test
	void 로그인_정보가_비어_있으면_400이다() throws Exception {
		mockMvc.perform(post("/api/login").contentType(MediaType.APPLICATION_JSON).content("{}"))
			.andExpect(status().isBadRequest());
	}

	private int count(String table) {
		return jdbcClient.sql("select count(*) from " + table).query(Integer.class).single();
	}

	private ResultActions login(String googleSub) throws Exception {
		return loginWith(sign(GOOGLE, claims(googleSub)));
	}

	private ResultActions loginWith(String credential) throws Exception {
		return mockMvc.perform(post("/api/login").contentType(MediaType.APPLICATION_JSON)
			.content("{\"credential\": \"" + credential + "\"}"));
	}

	private Cookie loginCookie(String googleSub) throws Exception {
		return login(googleSub).andExpect(status().isOk()).andReturn().getResponse().getCookie("knutips_login");
	}

	private ResultActions me(Cookie cookie) throws Exception {
		return mockMvc.perform(get("/api/me").cookie(cookie));
	}

	private ResultActions send(HttpMethod method, String path, Cookie cookie, String body) throws Exception {
		return mockMvc.perform(MockMvcRequestBuilders.request(method, path)
			.cookie(cookie)
			.contentType(MediaType.APPLICATION_JSON)
			.content(body));
	}

	private static JWTClaimsSet.Builder claims(String googleSub) {
		return new JWTClaimsSet.Builder().subject(googleSub)
			.audience("our-app")
			.issuer("https://accounts.google.com")
			.expirationTime(Date.from(Instant.now().plusSeconds(3600)));
	}

	private static String sign(RSAKey key, JWTClaimsSet.Builder claims) {
		try {
			SignedJWT jwt = new SignedJWT(new JWSHeader.Builder(JWSAlgorithm.RS256).keyID("google").build(), claims.build());
			jwt.sign(new RSASSASigner(key));
			return jwt.serialize();
		}
		catch (JOSEException e) {
			throw new IllegalStateException(e);
		}
	}

	private static RSAKey newKey() {
		try {
			return new RSAKeyGenerator(2048).keyID("google").generate();
		}
		catch (JOSEException e) {
			throw new IllegalStateException(e);
		}
	}

	private static HttpServer startGoogle() {
		try {
			HttpServer server = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
			server.createContext("/", exchange -> {
				byte[] body = new JWKSet(GOOGLE.toPublicJWK()).toString().getBytes();
				exchange.getResponseHeaders().add("Content-Type", "application/json");
				exchange.sendResponseHeaders(200, body.length);
				exchange.getResponseBody().write(body);
				exchange.close();
			});
			server.start();
			return server;
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}

}
