package com.knutips.member;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import com.knutips.search.Student;
import com.knutips.tip.TipRepository;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

// token 은 로그인한 기기의 쿠키에 든 값이다. 없거나 끝났으면 401 이다
@Service
@Transactional
public class MemberService {

	public static final String COOKIE = "knutips_login";

	static final Duration LOGIN_PERIOD = Duration.ofDays(30);

	private static final int TOKEN_BYTES = 32;

	// 화면은 대화를 30개까지 둔다
	private static final int MAX_DATA = 50;

	private final MemberRepository memberRepository;

	private final LoginSessionRepository loginSessionRepository;

	private final SavedTipRepository savedTipRepository;

	private final TipRepository tipRepository;

	private final MemberDataRepository memberDataRepository;

	private final JsonMapper jsonMapper;

	private final SecureRandom random = new SecureRandom();

	MemberService(MemberRepository memberRepository, LoginSessionRepository loginSessionRepository,
			SavedTipRepository savedTipRepository, TipRepository tipRepository, MemberDataRepository memberDataRepository,
			JsonMapper jsonMapper) {
		this.memberRepository = memberRepository;
		this.loginSessionRepository = loginSessionRepository;
		this.savedTipRepository = savedTipRepository;
		this.tipRepository = tipRepository;
		this.memberDataRepository = memberDataRepository;
		this.jsonMapper = jsonMapper;
	}

	// 처음 온 계정이면 회원으로 넣는다. 새 token 을 준다.
	// 하나로 묶으면 동시에 로그인할 때 서로를 기다리다 실패해서, 한 단계씩 따로 끝낸다
	@Transactional(propagation = Propagation.NOT_SUPPORTED)
	String login(String googleSub, Instant now) {
		loginSessionRepository.deleteExpired(now);
		memberRepository.join(googleSub, now);
		Member member = memberRepository.findByGoogleSub(googleSub).orElseThrow();
		byte[] bytes = new byte[TOKEN_BYTES];
		random.nextBytes(bytes);
		String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
		loginSessionRepository.save(new LoginSession(hash(token), member.getId(), now.plus(LOGIN_PERIOD)));
		return token;
	}

	void logout(String token) {
		if (token != null) {
			loginSessionRepository.delete(hash(token));
		}
	}

	@Transactional(readOnly = true)
	MyInfo read(String token) {
		Member member = find(token);
		Map<String, JsonNode> data = new LinkedHashMap<>();
		memberDataRepository.findAllOf(member.getId())
			.forEach(each -> data.put(each.getName(), jsonMapper.readTree(each.getValue())));
		return new MyInfo(member.getStudent(), member.getInterests(), savedTipRepository.findTipIds(member.getId()), data);
	}

	void changeStudent(String token, Student student) {
		find(token).changeStudent(student);
	}

	void changeInterests(String token, List<String> interests) {
		find(token).changeInterests(interests);
	}

	void saveTip(String token, String tipId) {
		Member member = find(token);
		if (!tipRepository.existsById(tipId)) {
			throw new ResponseStatusException(HttpStatus.NOT_FOUND);
		}
		savedTipRepository.save(member.getId(), tipId, Instant.now());
	}

	void removeTip(String token, String tipId) {
		savedTipRepository.remove(find(token).getId(), tipId);
	}

	void saveData(String token, String name, JsonNode value) {
		Long memberId = find(token).getId();
		if (memberDataRepository.countOthers(memberId, name) >= MAX_DATA) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
		}
		memberDataRepository.save(memberId, name, value.toString(), Instant.now());
	}

	void removeData(String token, String name) {
		memberDataRepository.remove(find(token).getId(), name);
	}

	void leave(String token) {
		memberRepository.leave(find(token).getId());
	}

	// 다른 기능이 로그인한 회원을 확인할 때 쓴다
	@Transactional(readOnly = true)
	public Long findId(String token) {
		return find(token).getId();
	}

	private Member find(String token) {
		return loginSessionRepository.findByTokenHashAndExpiresAtAfter(hash(token == null ? "" : token), Instant.now())
			.flatMap(session -> memberRepository.findById(session.getMemberId()))
			.orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
	}

	public static String hash(String token) {
		try {
			return HexFormat.of()
				.formatHex(MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8)));
		}
		catch (NoSuchAlgorithmException e) {
			throw new IllegalStateException(e);
		}
	}

	/**
	 * @param student 아직 넣지 않은 값은 null 이다
	 * @param interests 아직 고르지 않았으면 null 이다. 하나도 안 고르고 넘어갔으면 빈 목록이다
	 * @param savedTips 저장한 꿀팁의 id. 나중에 저장한 것부터
	 * @param data 화면이 맡긴 내용. 예: village(사과마을), chat.번호(챗봇 대화)
	 */
	record MyInfo(Student student, List<String> interests, List<String> savedTips, Map<String, JsonNode> data) {
	}

}
