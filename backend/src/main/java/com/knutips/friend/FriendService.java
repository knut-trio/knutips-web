package com.knutips.friend;

import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import com.knutips.member.MemberService;

// token 은 로그인 쿠키에 든 값이고, code 는 QR 에 든 값이다
@Service
@Transactional
class FriendService {

	static final Duration INVITE_PERIOD = Duration.ofMinutes(10);

	private static final int CODE_BYTES = 16;

	private final MemberService memberService;

	private final FriendProfileRepository friendProfileRepository;

	private final FriendInviteRepository friendInviteRepository;

	private final FriendshipRepository friendshipRepository;

	private final SecureRandom random = new SecureRandom();

	FriendService(MemberService memberService, FriendProfileRepository friendProfileRepository,
			FriendInviteRepository friendInviteRepository, FriendshipRepository friendshipRepository) {
		this.memberService = memberService;
		this.friendProfileRepository = friendProfileRepository;
		this.friendInviteRepository = friendInviteRepository;
		this.friendshipRepository = friendshipRepository;
	}

	@Transactional(readOnly = true)
	MyFriends read(String token) {
		Long me = memberService.findId(token);
		List<FriendshipRepository.Row> rows = friendshipRepository.findFriends(me);
		Map<Long, Map<String, String>> wears = memberService
			.findWears(rows.stream().map(FriendshipRepository.Row::getMemberId).toList());
		List<Friend> friends = rows.stream()
			.map(row -> new Friend(row.getId(), row.getNickname(), row.getDepartment(),
					wears.getOrDefault(row.getMemberId(), Map.of())))
			.toList();
		return friendProfileRepository.findById(me)
			.map(profile -> new MyFriends(profile.getNickname(), profile.isShowDepartment(), friends))
			.orElseGet(() -> new MyFriends(null, false, friends));
	}

	void changeProfile(String token, String nickname, boolean showDepartment) {
		friendProfileRepository.save(memberService.findId(token), nickname, showDepartment);
	}

	// 앞에 만든 QR 은 바로 쓸 수 없게 된다
	Invite invite(String token) {
		Long me = findIdWithNickname(token);
		byte[] bytes = new byte[CODE_BYTES];
		random.nextBytes(bytes);
		String code = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
		friendInviteRepository.save(me, MemberService.hash(code), Instant.now().plus(INVITE_PERIOD));
		return new Invite(code, INVITE_PERIOD.toSeconds());
	}

	@Transactional(readOnly = true)
	Inviter look(String token, String code) {
		Long me = memberService.findId(token);
		Long inviter = findInviter(code);
		String nickname = friendProfileRepository.findById(inviter).orElseThrow().getNickname();
		Map<String, String> wear = memberService.findWears(List.of(inviter)).getOrDefault(inviter, Map.of());
		if (inviter.equals(me)) {
			return new Inviter(nickname, Relation.ME, wear);
		}
		boolean friend = friendshipRepository.existsByLowIdAndHighId(Math.min(me, inviter), Math.max(me, inviter));
		return new Inviter(nickname, friend ? Relation.FRIEND : Relation.STRANGER, wear);
	}

	// QR 을 보여 준 것이 허락이라, 찍은 사람이 누르면 바로 친구가 된다. 이미 친구면 그대로 둔다
	void add(String token, String code) {
		Long me = findIdWithNickname(token);
		Long inviter = findInviter(code);
		if (inviter.equals(me)) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
		}
		friendshipRepository.save(Math.min(me, inviter), Math.max(me, inviter), Instant.now());
	}

	void remove(String token, Long friendshipId) {
		friendshipRepository.remove(friendshipId, memberService.findId(token));
	}

	// 별명이 없으면 친구에게 보여 줄 이름이 없다
	private Long findIdWithNickname(String token) {
		Long me = memberService.findId(token);
		if (!friendProfileRepository.existsById(me)) {
			throw new ResponseStatusException(HttpStatus.CONFLICT);
		}
		return me;
	}

	private Long findInviter(String code) {
		return friendInviteRepository.findByCodeHashAndExpiresAtAfter(MemberService.hash(code), Instant.now())
			.map(FriendInvite::getMemberId)
			.orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
	}

	enum Relation {

		STRANGER, FRIEND, ME

	}

	/**
	 * @param nickname 아직 정하지 않았으면 null 이다
	 */
	record MyFriends(String nickname, boolean showDepartment, List<Friend> friends) {
	}

	/**
	 * @param seconds 쓸 수 있는 시간. 휴대폰 시계가 틀려도 맞도록 끝나는 때 대신 준다
	 */
	record Invite(String code, long seconds) {
	}

	record Inviter(String nickname, Relation relation, Map<String, String> wear) {
	}

}
