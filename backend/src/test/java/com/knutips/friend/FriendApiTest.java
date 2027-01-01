package com.knutips.friend;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.RepeatedTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import com.jayway.jsonpath.JsonPath;
import com.knutips.TestcontainersConfiguration;
import com.knutips.member.MemberService;

import jakarta.servlet.http.Cookie;

// 구글 로그인은 MemberApiTest 가 시험한다. 여기서는 로그인한 회원을 DB 에 바로 넣는다
@Import(TestcontainersConfiguration.class)
@SpringBootTest
@AutoConfigureMockMvc
class FriendApiTest {

	@Autowired
	MockMvc mockMvc;

	@Autowired
	JdbcClient jdbcClient;

	@BeforeEach
	void reset() {
		jdbcClient.sql("delete from member").update();
	}

	@Test
	void 처음에는_별명과_친구가_없고_학과는_숨긴다() throws Exception {
		friends(join("누티")).andExpect(status().isOk())
			.andExpect(header().string("Cache-Control", "no-store"))
			.andExpect(jsonPath("$.nickname").isEmpty())
			.andExpect(jsonPath("$.showDepartment").value(false))
			.andExpect(jsonPath("$.friends", hasSize(0)));
	}

	@Test
	void QR을_찍으면_서로의_목록에_나온다() throws Exception {
		Cookie apple = joinWithNickname("사과도둑");
		Cookie river = joinWithNickname("달래강");
		String code = invite(apple);

		look(river, code).andExpect(status().isOk())
			.andExpect(header().string("Cache-Control", "no-store"))
			.andExpect(jsonPath("$.nickname").value("사과도둑"))
			.andExpect(jsonPath("$.relation").value("STRANGER"));
		friends(river).andExpect(jsonPath("$.friends", hasSize(0)));

		add(river, code).andExpect(status().isNoContent());
		friends(river).andExpect(jsonPath("$.friends[*].nickname", contains("사과도둑")));
		friends(apple).andExpect(jsonPath("$.friends[*].nickname", contains("달래강")));
		look(river, code).andExpect(jsonPath("$.relation").value("FRIEND"));
	}

	@Test
	void QR_하나로_여러_명과_친구가_되고_나중에_사귄_친구가_앞에_온다() throws Exception {
		Cookie me = joinWithNickname("나무");
		String code = invite(me);
		for (String nickname : List.of("첫째", "둘째", "셋째")) {
			add(joinWithNickname(nickname), code).andExpect(status().isNoContent());
		}
		friends(me).andExpect(jsonPath("$.friends[*].nickname", contains("셋째", "둘째", "첫째")));
	}

	@Test
	void 이미_친구여도_다시_찍을_수_있고_한_번만_나온다() throws Exception {
		Cookie me = joinWithNickname("나무");
		Cookie friend = joinWithNickname("친구");
		add(friend, invite(me)).andExpect(status().isNoContent());
		add(friend, invite(me)).andExpect(status().isNoContent());
		add(me, invite(friend)).andExpect(status().isNoContent());
		friends(me).andExpect(jsonPath("$.friends", hasSize(1)));
	}

	@Test
	void 내_QR은_나인_것을_알려_주고_친구가_되지_않는다() throws Exception {
		Cookie me = joinWithNickname("나무");
		String code = invite(me);
		look(me, code).andExpect(jsonPath("$.relation").value("ME"));
		add(me, code).andExpect(status().isBadRequest());
		friends(me).andExpect(jsonPath("$.friends", hasSize(0)));
	}

	@Test
	void QR은_10분_동안_쓸_수_있다() throws Exception {
		Cookie me = joinWithNickname("나무");
		Cookie friend = joinWithNickname("친구");
		send(HttpMethod.POST, "/api/friends/invite", me, "").andExpect(jsonPath("$.seconds").value(600));
		String code = invite(me);
		assertThat(jdbcClient.sql("select timestampdiff(second, utc_timestamp(), expires_at) from friend_invite")
			.query(Integer.class)
			.single()).isBetween(570, 600);

		jdbcClient.sql("update friend_invite set expires_at = utc_timestamp() - interval 1 second").update();
		look(friend, code).andExpect(status().isNotFound());
		add(friend, code).andExpect(status().isNotFound());
		friends(friend).andExpect(jsonPath("$.friends", hasSize(0)));
	}

	@Test
	void QR을_새로_만들면_앞의_QR은_쓸_수_없다() throws Exception {
		Cookie me = joinWithNickname("나무");
		Cookie friend = joinWithNickname("친구");
		String old = invite(me);
		String code = invite(me);
		add(friend, old).andExpect(status().isNotFound());
		add(friend, code).andExpect(status().isNoContent());
	}

	@Test
	void QR에_든_값은_DB에_그대로_두지_않는다() throws Exception {
		String code = invite(joinWithNickname("나무"));
		assertThat(code).matches("[A-Za-z0-9_-]{22}");
		assertThat(jdbcClient.sql("select code_hash from friend_invite").query(String.class).single()).hasSize(64)
			.isNotEqualTo(code);
	}

	@Test
	void 별명을_정해야_QR을_만들고_친구가_된다() throws Exception {
		Cookie me = joinWithNickname("나무");
		Cookie noName = join("222");
		String code = invite(me);
		send(HttpMethod.POST, "/api/friends/invite", noName, "").andExpect(status().isConflict());
		// 누구인지는 별명을 정하기 전에도 볼 수 있다
		look(noName, code).andExpect(jsonPath("$.nickname").value("나무"));
		add(noName, code).andExpect(status().isConflict());
		friends(me).andExpect(jsonPath("$.friends", hasSize(0)));
	}

	@Test
	void 학과는_공개한_친구_것만_보인다() throws Exception {
		Cookie open = joinWithNickname("공개");
		Cookie hidden = joinWithNickname("비공개");
		jdbcClient.sql("update member set department = '컴퓨터공학과'").update();
		changeProfile(open, "공개", true).andExpect(status().isNoContent());
		add(hidden, invite(open)).andExpect(status().isNoContent());

		friends(hidden).andExpect(jsonPath("$.friends[0].department").value("컴퓨터공학과"));
		friends(open).andExpect(jsonPath("$.showDepartment").value(true))
			.andExpect(jsonPath("$.friends[0].nickname").value("비공개"))
			.andExpect(jsonPath("$.friends[0].department").isEmpty());
	}

	@Test
	void 친구와_QR을_찍은_사람에게_누티_옷차림만_보인다() throws Exception {
		Cookie apple = joinWithNickname("사과도둑");
		Cookie river = joinWithNickname("달래강");
		String code = invite(apple);
		look(river, code).andExpect(jsonPath("$.wear").isEmpty());

		village(apple, "{\"apples\": 23, \"closet\": [\"beret\", \"scarf\"], \"wear\": {\"hat\": \"beret\"}}");
		assertThat(body(look(river, code)))
			.isEqualTo("{\"nickname\":\"사과도둑\",\"relation\":\"STRANGER\",\"wear\":{\"hat\":\"beret\"}}");
		add(river, code).andExpect(status().isNoContent());
		String friends = body(friends(river));
		assertThat(JsonPath.<String>read(friends, "$.friends[0].wear.hat")).isEqualTo("beret");
		assertThat(friends).doesNotContain("scarf", "23", "closet", "memberId");
		friends(apple).andExpect(jsonPath("$.friends[0].wear").isEmpty());

		village(apple, "{\"wear\": {}}");
		friends(river).andExpect(jsonPath("$.friends[0].wear").isEmpty());
	}

	// 마을은 화면이 보낸 그대로 저장한다. 한 사람이 이상하게 저장해도 친구의 목록은 열린다
	@ParameterizedTest
	@ValueSource(strings = { "[]", "1", "{\"wear\": 1}", "{\"wear\": [\"beret\"]}",
			"{\"wear\": {\"hat\": \"<b>\", \"top\": 3, \"extra\": {\"a\": 1}, \"memo\": \"secret\"}}",
			"{\"wear\": {\"hat\": \"abcdefghijklmnopqrstu\"}}" })
	void 옷_이름이_아닌_것은_친구에게_주지_않는다(String village) throws Exception {
		Cookie me = joinWithNickname("나무");
		Cookie friend = joinWithNickname("친구");
		add(friend, invite(me)).andExpect(status().isNoContent());
		village(friend, village);
		friends(me).andExpect(status().isOk()).andExpect(jsonPath("$.friends[0].wear").isEmpty());
	}

	@Test
	void 별명을_바꾸면_친구에게도_바뀐_별명이_보인다() throws Exception {
		Cookie me = joinWithNickname("나무");
		Cookie friend = joinWithNickname("친구");
		add(friend, invite(me)).andExpect(status().isNoContent());
		changeProfile(me, "큰 나무", false).andExpect(status().isNoContent());
		friends(me).andExpect(jsonPath("$.nickname").value("큰 나무"));
		friends(friend).andExpect(jsonPath("$.friends[0].nickname").value("큰 나무"));
	}

	@Test
	void 친구를_끊으면_서로의_목록에서_사라지고_남의_관계는_끊지_못한다() throws Exception {
		Cookie me = joinWithNickname("나무");
		Cookie friend = joinWithNickname("친구");
		Cookie stranger = joinWithNickname("남남");
		add(friend, invite(me)).andExpect(status().isNoContent());
		String path = "/api/friends/" + JsonPath.read(body(friends(me)), "$.friends[0].id");

		send(HttpMethod.DELETE, path, stranger, "").andExpect(status().isNoContent());
		friends(me).andExpect(jsonPath("$.friends", hasSize(1)));

		send(HttpMethod.DELETE, path, friend, "").andExpect(status().isNoContent());
		send(HttpMethod.DELETE, path, friend, "").andExpect(status().isNoContent());
		friends(me).andExpect(jsonPath("$.friends", hasSize(0)));
		friends(friend).andExpect(jsonPath("$.friends", hasSize(0)));
	}

	@Test
	void 탈퇴하면_별명과_QR과_친구_관계가_지워진다() throws Exception {
		Cookie me = joinWithNickname("나무");
		Cookie friend = joinWithNickname("친구");
		String code = invite(me);
		add(friend, code).andExpect(status().isNoContent());

		send(HttpMethod.DELETE, "/api/me", me, "").andExpect(status().isNoContent());
		friends(friend).andExpect(jsonPath("$.nickname").value("친구")).andExpect(jsonPath("$.friends", hasSize(0)));
		look(friend, code).andExpect(status().isNotFound());
		assertThat(List.of(count("friend_profile"), count("friend_invite"), count("friendship"))).containsExactly(1, 0, 0);
	}

	@RepeatedTest(10)
	void 서로_동시에_찍어도_한_번만_친구가_된다() throws Exception {
		Cookie me = joinWithNickname("나무");
		Cookie friend = joinWithNickname("친구");
		String mine = invite(me);
		String theirs = invite(friend);
		List<Callable<Integer>> scans = new ArrayList<>();
		for (int i = 0; i < 8; i++) {
			scans.add(() -> add(friend, mine).andReturn().getResponse().getStatus());
			scans.add(() -> add(me, theirs).andReturn().getResponse().getStatus());
		}
		assertThat(together(scans)).containsOnly(204);
		friends(me).andExpect(jsonPath("$.friends", hasSize(1)));
	}

	@RepeatedTest(3)
	void 여러_명이_한_QR을_동시에_찍어도_모두_친구가_된다() throws Exception {
		Cookie me = joinWithNickname("나무");
		String code = invite(me);
		List<Callable<Integer>> scans = new ArrayList<>();
		for (int i = 0; i < 30; i++) {
			Cookie friend = joinWithNickname("친구" + i);
			scans.add(() -> add(friend, code).andReturn().getResponse().getStatus());
		}
		assertThat(together(scans)).containsOnly(204);
		friends(me).andExpect(jsonPath("$.friends", hasSize(30)));
	}

	@ParameterizedTest
	@CsvSource(delimiter = '|', value = { "  사과 도둑  |사과 도둑", "Nuti 23|Nuti 23", "小苹果|小苹果",
			// 자음과 모음으로 나뉜 '누티'
			"\u1102\u116E\u1110\u1175|누티", "가나다라마바사아자차|가나다라마바사아자차" })
	void 별명은_앞뒤_빈칸을_빼고_한글을_모아서_저장한다(String nickname, String saved) throws Exception {
		Cookie me = join("111");
		changeProfile(me, nickname, false).andExpect(status().isNoContent());
		friends(me).andExpect(jsonPath("$.nickname").value(saved));
	}

	@ParameterizedTest
	@ValueSource(strings = { "", " ", "가", " 가 ", "가나다라마바사아자차카", "<b>누티", "누티\\n누티", "@누티", "\u3164\u3164", "누\u200B티",
			"\u202E누티" })
	void 보이지_않거나_너무_짧거나_긴_별명은_받지_않는다(String nickname) throws Exception {
		changeProfile(join("111"), nickname, false).andExpect(status().isBadRequest());
	}

	@ParameterizedTest
	@CsvSource(delimiter = '|', quoteCharacter = '`', value = { "PUT|/api/friends/me|{\"nickname\": \"누티\"}",
			"PUT|/api/friends/me|{\"nickname\": null, \"showDepartment\": false}",
			"POST|/api/friends|{}", "POST|/api/friends/invite/look|{}", "DELETE|/api/friends/abc|{}" })
	void 빠지거나_이상한_값은_400이다(String method, String path, String body) throws Exception {
		send(HttpMethod.valueOf(method), path, joinWithNickname("나무"), body).andExpect(status().isBadRequest());
	}

	@ParameterizedTest
	@ValueSource(strings = { "", "made-up", "가짜" })
	void 모르는_QR은_404다(String code) throws Exception {
		Cookie me = joinWithNickname("나무");
		look(me, code).andExpect(status().isNotFound());
		add(me, code).andExpect(status().isNotFound());
	}

	@ParameterizedTest
	@CsvSource(delimiter = '|', quoteCharacter = '`', value = { "GET|/api/friends|", "PUT|/api/friends/me|{\"nickname\": \"누티\", \"showDepartment\": false}",
			"POST|/api/friends/invite|", "POST|/api/friends/invite/look|{\"code\": \"a\"}", "POST|/api/friends|{\"code\": \"a\"}",
			"DELETE|/api/friends/1|" })
	void 로그인하지_않으면_401이다(String method, String path, String body) throws Exception {
		send(HttpMethod.valueOf(method), path, new Cookie(MemberService.COOKIE, "made-up"), body == null ? "" : body)
			.andExpect(status().isUnauthorized());
		mockMvc.perform(request(HttpMethod.valueOf(method), path).contentType(MediaType.APPLICATION_JSON)
			.content(body == null ? "" : body)).andExpect(status().isUnauthorized());
	}

	private static List<Integer> together(List<Callable<Integer>> calls) throws Exception {
		List<Integer> statuses = new ArrayList<>();
		try (var executor = Executors.newFixedThreadPool(8)) {
			for (var result : executor.invokeAll(calls)) {
				statuses.add(result.get());
			}
		}
		return statuses;
	}

	private int count(String table) {
		return jdbcClient.sql("select count(*) from " + table).query(Integer.class).single();
	}

	private Cookie join(String name) {
		// 쿠키에는 한글을 넣지 못한다. 구글 번호 자리에도 같은 값을 넣는다
		String token = "token-" + name.hashCode();
		jdbcClient.sql("insert into member (google_sub, joined_at) values (?, utc_timestamp())").param(token).update();
		jdbcClient.sql("""
				insert into login_session (token_hash, member_id, expires_at)
				select ?, id, utc_timestamp() + interval 1 day from member where google_sub = ?""")
			.param(MemberService.hash(token))
			.param(token)
			.update();
		return new Cookie(MemberService.COOKIE, token);
	}

	private Cookie joinWithNickname(String nickname) throws Exception {
		Cookie cookie = join(nickname);
		changeProfile(cookie, nickname, false).andExpect(status().isNoContent());
		return cookie;
	}

	private ResultActions changeProfile(Cookie cookie, String nickname, boolean showDepartment) throws Exception {
		return send(HttpMethod.PUT, "/api/friends/me", cookie,
				"{\"nickname\": \"" + nickname + "\", \"showDepartment\": " + showDepartment + "}");
	}

	private void village(Cookie cookie, String village) throws Exception {
		send(HttpMethod.PUT, "/api/me/data/village", cookie, village).andExpect(status().is2xxSuccessful());
	}

	private String invite(Cookie cookie) throws Exception {
		return JsonPath.read(body(send(HttpMethod.POST, "/api/friends/invite", cookie, "").andExpect(status().isOk())), "$.code");
	}

	private ResultActions look(Cookie cookie, String code) throws Exception {
		return send(HttpMethod.POST, "/api/friends/invite/look", cookie, "{\"code\": \"" + code + "\"}");
	}

	private ResultActions add(Cookie cookie, String code) throws Exception {
		return send(HttpMethod.POST, "/api/friends", cookie, "{\"code\": \"" + code + "\"}");
	}

	private ResultActions friends(Cookie cookie) throws Exception {
		return send(HttpMethod.GET, "/api/friends", cookie, "");
	}

	private ResultActions send(HttpMethod method, String path, Cookie cookie, String body) throws Exception {
		return mockMvc.perform(request(method, path).cookie(cookie).contentType(MediaType.APPLICATION_JSON).content(body));
	}

	private static String body(ResultActions result) throws Exception {
		return result.andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
	}

}
