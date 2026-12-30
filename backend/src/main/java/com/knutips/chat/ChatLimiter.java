package com.knutips.chat;

import java.io.UncheckedIOException;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.Semaphore;
import java.util.function.Supplier;

import org.springframework.stereotype.Component;

/**
 * 한 사람이 AI 를 오래 차지하지 못하게 질문 횟수를 센다. 횟수는 저장하지 않아서 서버를 다시 켜면 0부터 센다.
 */
@Component
public class ChatLimiter {

	static final int PER_MINUTE = 5;

	static final int PER_DAY = 50;

	// 학교 와이파이에서는 여러 학생이 같은 주소로 보일 수 있어서 넉넉하게 둔다
	static final int PER_MINUTE_BY_ADDRESS = 30;

	// 답하는 하나와 기다리는 열
	static final int MAX_INSIDE = 11;

	private static final Duration MINUTE = Duration.ofMinutes(1);

	// 연결이 일찍 끊겨 run 을 부르지 못한 질문의 자리를 비울 때까지. 화면은 3분까지 기다린다
	private static final Duration ABANDONED = Duration.ofMinutes(5);

	private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");

	// AI 는 한 번에 하나씩 답한다. 먼저 온 질문부터 답한다
	private final Semaphore turn = new Semaphore(1, true);

	private final Map<String, Usage> devices = new HashMap<>();

	private final Map<String, Usage> addresses = new HashMap<>();

	private LocalDate today;

	// 답하는 중이거나 기다리는 질문
	private final Set<Ticket> inside = new HashSet<>();

	public enum Limit {

		// 1분 한도 / 하루 한도 / 지금 질문이 많다
		MINUTE, DAY, BUSY

	}

	/**
	 * 질문을 받을지 정한다. 받은 질문은 run 으로 답하면 자리가 빈다.
	 * @param device 기기마다 다른 이름. 없으면 기기로는 세지 않는다
	 * @param address 인터넷 주소. 없으면 주소로는 세지 않는다
	 */
	synchronized Ticket enter(String device, String address, Instant now) {
		LocalDate date = LocalDate.ofInstant(now, SEOUL);
		if (!date.equals(today)) {
			today = date;
			devices.clear();
			addresses.clear();
		}
		inside.removeIf(ticket -> ticket.at.plus(ABANDONED).isBefore(now));
		Usage byDevice = usage(devices, device, now);
		Usage byAddress = usage(addresses, address, now);
		if (byDevice.day >= PER_DAY) {
			throw new LimitExceededException(Limit.DAY, PER_DAY);
		}
		if (byDevice.recent.size() >= PER_MINUTE) {
			Duration wait = Duration.between(now, byDevice.recent.getFirst().plus(MINUTE));
			// 29.1초 남았으면 30초라고 알려 준다
			throw new LimitExceededException(Limit.MINUTE, wait.plusMillis(999).toSeconds());
		}
		if (byAddress.recent.size() >= PER_MINUTE_BY_ADDRESS || inside.size() >= MAX_INSIDE) {
			throw new LimitExceededException(Limit.BUSY, 0);
		}
		byDevice.add(now);
		byAddress.add(now);
		if (device != null) {
			devices.put(device, byDevice);
		}
		if (address != null) {
			addresses.put(address, byAddress);
		}
		Ticket ticket = new Ticket(byDevice, byAddress, now, PER_DAY - byDevice.day);
		inside.add(ticket);
		return ticket;
	}

	// 차례를 기다렸다가 답한다. 답하지 못했으면 세지 않은 것으로 돌린다
	<T> T run(Ticket ticket, Supplier<T> work) {
		try {
			turn.acquireUninterruptibly();
			try {
				return work.get();
			}
			finally {
				turn.release();
			}
		}
		catch (UncheckedIOException e) {
			// 학생이 화면을 닫은 것은 센다. 세지 않으면 묻고 닫기를 되풀이해 한도를 피할 수 있다
			throw e;
		}
		catch (RuntimeException e) {
			cancel(ticket);
			throw e;
		}
		finally {
			leave(ticket);
		}
	}

	private synchronized void cancel(Ticket ticket) {
		ticket.byDevice.remove(ticket.at);
		ticket.byAddress.remove(ticket.at);
	}

	private synchronized void leave(Ticket ticket) {
		inside.remove(ticket);
	}

	private static Usage usage(Map<String, Usage> usages, String key, Instant now) {
		Usage usage = key == null ? new Usage() : usages.getOrDefault(key, new Usage());
		while (!usage.recent.isEmpty() && !usage.recent.getFirst().plus(MINUTE).isAfter(now)) {
			usage.recent.removeFirst();
		}
		return usage;
	}

	private static final class Usage {

		private final Deque<Instant> recent = new ArrayDeque<>();

		private int day;

		private void add(Instant now) {
			recent.addLast(now);
			day++;
		}

		private void remove(Instant at) {
			recent.remove(at);
			day--;
		}

	}

	static final class Ticket {

		private final Usage byDevice;

		private final Usage byAddress;

		private final Instant at;

		private final int left;

		private Ticket(Usage byDevice, Usage byAddress, Instant at, int left) {
			this.byDevice = byDevice;
			this.byAddress = byAddress;
			this.at = at;
			this.left = left;
		}

		// 오늘 더 물을 수 있는 횟수
		int left() {
			return left;
		}

	}

	static final class LimitExceededException extends RuntimeException {

		private final Limit limit;

		private final long value;

		private LimitExceededException(Limit limit, long value) {
			super(limit.name());
			this.limit = limit;
			this.value = value;
		}

		Limit limit() {
			return limit;
		}

		// MINUTE 이면 기다릴 초, DAY 이면 하루에 물을 수 있는 횟수
		long value() {
			return value;
		}

	}

}
