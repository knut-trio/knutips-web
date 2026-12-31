package com.knutips.bus;

/**
 * 정류장으로 오고 있는 버스 한 대.
 * @param stopId 정류장 번호. bus.json 의 stopId 와 같다
 * @param routeId 노선 번호. 141번처럼 같은 이름이어도 가는 길이 다르면 번호가 다르다. bus.json 의 routes 에 있다
 * @param number 버스에 적힌 이름. 예: 141
 * @param seconds 도착할 때까지 남은 초
 * @param stops 남은 정류장 수
 */
public record BusArrival(String stopId, String routeId, String number, int seconds, int stops) {
}
