package com.knutips.chat;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.Test;

import com.knutips.chat.ChatLimiter.Limit;
import com.knutips.chat.ChatLimiter.LimitExceededException;
import com.knutips.chat.ChatLimiter.Ticket;

class ChatLimiterTest {

	// 한국 시각 낮 12시
	static final Instant NOON = Instant.parse("2027-01-04T03:00:00Z");

	final ChatLimiter limiter = new ChatLimiter();

	@Test
	void 한_사람은_1분에_5번까지_묻고_기다리면_다시_묻는다() {
		for (int i = 0; i < 5; i++) {
			ask("고래", null, NOON.plusSeconds(i * 10));
		}
		assertBlocked("고래", null, NOON.plusSeconds(45), Limit.MINUTE, 15);
		ask("낙타", null, NOON.plusSeconds(45));
		ask("고래", null, NOON.plusSeconds(60));
	}

	@Test
	void 하루에_50번까지_묻고_한국_시각_밤_12시에_다시_센다() {
		for (int i = 0; i < 50; i++) {
			assertThat(ask("고래", null, NOON.plusSeconds(i * 60))).isEqualTo(49 - i);
		}
		assertBlocked("고래", null, Instant.parse("2027-01-04T14:59:59Z"), Limit.DAY, 50);
		assertThat(ask("고래", null, Instant.parse("2027-01-04T15:00:00Z"))).isEqualTo(49);
	}

	@Test
	void 같은_주소는_기기를_바꿔도_1분에_30번까지_묻는다() {
		for (int i = 0; i < 30; i++) {
			ask("기기" + i, "192.0.2.1", NOON);
		}
		assertBlocked("새 기기", "192.0.2.1", NOON, Limit.BUSY, 0);
		ask("새 기기", "192.0.2.2", NOON);
		ask("새 기기", "192.0.2.1", NOON.plusSeconds(60));
	}

	@Test
	void 답하는_하나와_기다리는_열까지만_받는다() {
		List<Ticket> tickets = new ArrayList<>();
		for (int i = 0; i < 11; i++) {
			tickets.add(limiter.enter("기기" + i, null, NOON));
		}
		assertBlocked("새 기기", null, NOON, Limit.BUSY, 0);
		limiter.run(tickets.getFirst(), () -> "답");
		limiter.enter("새 기기", null, NOON);
	}

	@Test
	void 답을_시작하지_못한_질문의_자리는_5분_뒤에_빈다() {
		for (int i = 0; i < 11; i++) {
			limiter.enter("기기" + i, null, NOON);
		}
		assertBlocked("새 기기", null, NOON.plusSeconds(299), Limit.BUSY, 0);
		limiter.enter("새 기기", null, NOON.plusSeconds(301));
	}

	@Test
	void 답하지_못한_질문은_세지_않는다() {
		for (int i = 0; i < 60; i++) {
			Ticket ticket = limiter.enter("고래", "192.0.2.1", NOON);
			assertThatThrownBy(() -> limiter.run(ticket, () -> {
				throw new IllegalStateException("AI 가 꺼졌다");
			})).isInstanceOf(IllegalStateException.class);
		}
		assertThat(ask("고래", "192.0.2.1", NOON)).isEqualTo(49);
	}

	@Test
	void 묻고_화면을_닫은_질문은_센다() {
		Ticket ticket = limiter.enter("고래", null, NOON);
		assertThatThrownBy(() -> limiter.run(ticket, () -> {
			throw new UncheckedIOException(new IOException("화면을 닫았다"));
		})).isInstanceOf(UncheckedIOException.class);
		assertThat(ask("고래", null, NOON)).isEqualTo(48);
	}

	private int ask(String device, String address, Instant now) {
		Ticket ticket = limiter.enter(device, address, now);
		limiter.run(ticket, () -> "답");
		return ticket.left();
	}

	private void assertBlocked(String device, String address, Instant now, Limit limit, long value) {
		assertThatThrownBy(() -> limiter.enter(device, address, now))
			.isInstanceOfSatisfying(LimitExceededException.class, e -> {
				assertThat(e.limit()).isEqualTo(limit);
				assertThat(e.value()).isEqualTo(value);
			});
	}

}
