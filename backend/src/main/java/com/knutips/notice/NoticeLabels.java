package com.knutips.notice;

import java.time.DateTimeException;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.TreeSet;
import java.util.regex.MatchResult;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.IntStream;
import java.util.stream.Stream;

/**
 * 공지 제목과 본문에서 "누구에게, 언제까지"를 읽은 이름표. 짐작하지 않고, 적혀 있지 않으면 비워 둔다.
 * @param deadline 신청 마감일. 모르면 null
 * @param target 신청대상·지원자격에 적힌 글. 모르면 null 이고, 원문을 확인해야 한다
 * @param statuses 대상에 적힌 학생 상태. 비어 있으면 조건이 없는 게 아니라 읽지 못한 것일 수 있다
 * @param grades 대상에 적힌 학년. 신입생처럼 학년 없이 적힌 대상에는 해당하지 않는다
 * @param departments 대상에 적힌 학과·학부
 */
public record NoticeLabels(LocalDate deadline, String target, Set<StudentStatus> statuses, Set<Integer> grades,
		List<String> departments) {

	private static final int MAX_TARGET_LENGTH = 300;

	// 줄 앞의 번호나 기호. 예: "1.", "가.", "1)", "○", "[", "("
	private static final String MARKER = "^(?<marker>\\d+\\s*[.)]|[가-하]\\s*[.)]|[^가-힣A-Za-z0-9(\\[~\\s]+|[(\\[])?\\s*[(\\[]?\\s*";

	// 연도는 없거나 두 자리일 수 있다. 예: 2027.1.25. / 2027년 1월 15일 / 1. 15. / 26.12.18.
	private static final String DATE = "(?<!\\d)(?:(\\d{4}|\\d{2})\\s*[.년]\\s*)?(\\d{1,2})\\s*[.월]\\s*(\\d{1,2})(?!\\d)";

	private static final Pattern DATE_PATTERN = Pattern.compile(DATE);

	// 채용 공지는 제목에만 마감일을 적기도 한다. 예: 신입사원 채용(~1.14) / 9기 모집(~11/3)
	private static final Pattern TITLE_END = Pattern
		.compile("[~∼～]\\s*((?:\\d{2,4}\\s*[./년]\\s*)?\\d{1,2}\\s*[./월]\\s*\\d{1,2})(?!\\d)");

	private static final Pattern PERIOD_LINE = Pattern.compile(MARKER
			+ "(?:(?:\\d차\\s*)?[가-힣·\\s]{0,12}?(?:신청|접수|모집|제출)\\s*(?:기간|기한|일정)|[가-힣\\s]{0,8}마감일|기한|신청\\s*방법)"
			+ "\\s*[)\\]]?\\s*[:：]?\\s*(?<value>(?:~|" + DATE + ").*|)$");

	private static final Pattern PERIOD_START = Pattern.compile("^(?:~|" + DATE + ")");

	private static final Pattern TARGET_LINE = Pattern.compile(MARKER
			+ "(?:(?:신청|지원|모집|참가|참여|운영|선발)\\s*(?:대상|자격)|선발\\s*조건|자격\\s*요건|대상\\s*(?:학과|학부)|(?<=\\()대상(?=\\)))"
			+ "\\s*(?:[)\\]]\\s*[:：]?|[:：]|$)\\s*(?<value>.*)$");

	private static final Pattern EXCLUDED = Pattern.compile("제외|불가");

	// "2024학년도"의 4학년은 학년이 아니다
	private static final Pattern GRADE = Pattern.compile(
			"(?<!\\d)([1-4](?:\\s*[,·]\\s*[1-4])*)(?:\\s*학년)?(?:\\s*[~∼～-]\\s*([1-4]))?\\s*학년(?!도)(\\s*이상)?");

	private static final Pattern DEPARTMENT = Pattern.compile("[가-힣]{2,}(?:학과|학부)(?![가-힣]*\\s*무관)");

	private static final Pattern NOT_DEPARTMENT_NAME = Pattern.compile("^(?:소속|해당|개설|모든|계약|전체|타|본인|지원|희망|관련|대상|전략).*");

	// 누구에게 하는 공지인지 읽지 못해서 원문을 확인해야 하는지
	public boolean targetUnknown() {
		return statuses.isEmpty() && grades.isEmpty() && departments.isEmpty();
	}

	static NoticeLabels read(String title, String content, LocalDate postedOn) {
		List<String> lines = content.lines().toList();
		String target = readTarget(lines);
		// 한 줄이나 괄호 안에 제외한다는 말이 있으면 그 부분은 통째로 읽지 않는다
		List<String> parts = target == null ? List.of()
				: Stream.of(target.split("[\\n()\\[\\]]")).filter(part -> !EXCLUDED.matcher(part).find()).toList();
		LocalDate deadline = readDeadline(lines, postedOn);
		return new NoticeLabels(deadline == null ? readTitleDeadline(title, postedOn) : deadline, shorten(target), readStatuses(parts), readGrades(parts),
				readDepartments(parts));
	}

	private static LocalDate readDeadline(List<String> lines, LocalDate postedOn) {
		return IntStream.range(0, lines.size())
			.mapToObj(i -> readPeriodEnd(lines, i, postedOn))
			.filter(Objects::nonNull)
			.max(Comparator.naturalOrder())
			.orElse(null);
	}

	private static LocalDate readTitleDeadline(String title, LocalDate postedOn) {
		Matcher end = TITLE_END.matcher(title);
		return end.find() ? readDate(end.group(1).replace('/', '.'), postedOn) : null;
	}

	private static LocalDate readPeriodEnd(List<String> lines, int index, LocalDate postedOn) {
		Matcher line = PERIOD_LINE.matcher(lines.get(index));
		if (isNote(lines.get(index)) || !line.find()) {
			return null;
		}
		String period = line.group("value");
		if (period.isEmpty() && index + 1 < lines.size() && PERIOD_START.matcher(lines.get(index + 1)).find()) {
			period = lines.get(index + 1);
		}
		String[] startAndEnd = period.split("[~∼～]", 2);
		LocalDate start = readDate(startAndEnd[0], postedOn);
		return startAndEnd.length == 1 ? start : readDate(startAndEnd[1], start == null ? postedOn : start);
	}

	// 연도가 없으면 기준 날짜와 가장 가까운 해로 본다. 예: 12월 10일 ~ 1월 5일
	private static LocalDate readDate(String text, LocalDate near) {
		Matcher date = DATE_PATTERN.matcher(text);
		if (!date.find()) {
			return null;
		}
		int month = Integer.parseInt(date.group(2));
		int day = Integer.parseInt(date.group(3));
		try {
			if (date.group(1) != null) {
				int year = Integer.parseInt(date.group(1));
				return LocalDate.of(year < 100 ? 2000 + year : year, month, day);
			}
			return IntStream.rangeClosed(near.getYear() - 1, near.getYear() + 1)
				.mapToObj(year -> LocalDate.of(year, month, 1).plusDays(day - 1L))
				.min(Comparator.comparing(candidate -> Math.abs(ChronoUnit.DAYS.between(near, candidate))))
				.orElseThrow();
		}
		catch (DateTimeException e) {
			return null;
		}
	}

	private static String readTarget(List<String> lines) {
		List<String> found = new ArrayList<>();
		for (int i = 0; i < lines.size(); i++) {
			Matcher line = TARGET_LINE.matcher(lines.get(i));
			if (!line.find()) {
				continue;
			}
			String value = line.group("value");
			if (value.startsWith("첨부") || value.startsWith("붙임")) {
				continue;
			}
			if (!value.isEmpty()) {
				found.add(value);
			}
			String marker = markerKind(line.group("marker"));
			for (int next = i + 1; next < lines.size() && isInside(lines.get(next), marker); next++) {
				if (!isNote(lines.get(next))) {
					found.add(lines.get(next));
				}
			}
		}
		return found.isEmpty() ? null : String.join("\n", found);
	}

	// 같은 모양의 번호가 다시 나오면 다음 항목이다. 번호가 없는 글은 어디까지인지 몰라 그 줄만 읽는다
	private static boolean isInside(String line, String marker) {
		if (marker.isEmpty() || TARGET_LINE.matcher(line).find() || PERIOD_LINE.matcher(line).find()) {
			return false;
		}
		Matcher start = Pattern.compile(MARKER).matcher(line);
		return !start.find() || !markerKind(start.group("marker")).equals(marker);
	}

	private static String markerKind(String marker) {
		return marker == null ? "" : marker.replaceAll("\\s", "").replaceAll("\\d+", "1").replaceAll("[가-하]", "가");
	}

	private static boolean isNote(String line) {
		return line.startsWith("※") || line.startsWith("*");
	}

	private static Set<StudentStatus> readStatuses(List<String> parts) {
		String text = String.join("\n", parts);
		Set<StudentStatus> statuses = EnumSet.noneOf(StudentStatus.class);
		for (StudentStatus status : StudentStatus.values()) {
			if (status.isIn(text)) {
				statuses.add(status);
			}
		}
		return statuses;
	}

	private static Set<Integer> readGrades(List<String> parts) {
		Set<Integer> grades = new TreeSet<>();
		for (String part : parts) {
			// 우리 학교는 전문대가 아니다
			if (part.contains("전문대")) {
				continue;
			}
			Matcher grade = GRADE.matcher(part);
			while (grade.find()) {
				List<Integer> written = Stream.of(grade.group(1).split("\\s*[,·]\\s*")).map(Integer::valueOf).toList();
				grades.addAll(written);
				int last = grade.group(3) != null ? 4
						: grade.group(2) != null ? Integer.parseInt(grade.group(2)) : written.getLast();
				IntStream.rangeClosed(written.getLast(), last).forEach(grades::add);
			}
		}
		return grades;
	}

	private static List<String> readDepartments(List<String> parts) {
		return parts.stream()
			.flatMap(part -> DEPARTMENT.matcher(part).results())
			.map(MatchResult::group)
			.filter(name -> !NOT_DEPARTMENT_NAME.matcher(name).matches())
			.distinct()
			.toList();
	}

	private static String shorten(String target) {
		return target == null || target.length() <= MAX_TARGET_LENGTH ? target
				: target.substring(0, MAX_TARGET_LENGTH) + "…";
	}

}
