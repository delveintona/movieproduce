"use client";
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { distanceLabel } from "@/lib/parking";
import { openAt, todayHours, type Nearby, type Place } from "@/lib/nearby";
import { longMap, secure } from "@/lib/maplink";

function Open({ p }: { p: Place }) {
  if (p.periods?.length === 1 && !p.periods[0].close) return <span className="nb__open is-on">24시간</span>;
  const o = openAt(p);
  if (o === undefined) return null;
  return <span className={`nb__open${o ? " is-on" : ""}`}>{o ? "영업 중" : "영업 종료"}</span>;
}

function Row({ p }: { p: Place }) {
  const hours = todayHours(p);
  return (
    <li className="nb__row">
      <span className="nb__main">
        <a href={secure(p.url) || longMap(p.address ? `${p.name} ${p.address}` : p.name)} target="_blank" rel="noreferrer" className="nb__name">{p.name}</a>
        {p.kind && <span className="nb__kind">{p.kind}</span>}
      </span>
      <span className="nb__meta">
        {p.rating ? <span className="nb__star" aria-label={`별점 ${p.rating.toFixed(1)}`}>★ {p.rating.toFixed(1)}{p.reviews ? <span className="nb__rev"> ({p.reviews})</span> : null}</span> : null}
        <Open p={p} />
        {p.distance ? <span className="nb__dist">{distanceLabel(p.distance)}</span> : null}
      </span>
      {hours && <span className="nb__hours">오늘 {hours}</span>}
    </li>
  );
}

/** Restaurants (4 stars and up when ratings are known) and convenience stores around a location. */
export function NearbyList({ n, finding, onRefresh, compact }: { n?: Nearby | null; finding?: boolean; onRefresh?: () => void; compact?: boolean }) {
  const [more, setMore] = useState(false);
  if (!n && !finding) return null;
  const food = n?.food || [];
  const store = n?.store || [];
  const shown = more ? food : food.slice(0, compact ? 3 : 4);
  return (
    <div className="nb">
      <h3 className="nb__title"><Icon name="cup" size={16} /> 근처 식당·편의점</h3>
      {finding && !n ? <p className="nb__empty">주변 가게를 찾는 중이에요</p> : (
        <>
          <p className="nb__sub">식당{n?.source === "google" ? " (별점 4점 이상)" : n?.rule === "crew" ? " (빨리 먹을 수 있고 단체로 가기 무난한 곳)" : ""}</p>
          {food.length ? <ul className="nb__list">{shown.map((p, i) => <Row key={i} p={p} />)}</ul> : <p className="nb__empty">800m 안에 {n?.source === "google" ? "별점 4점 이상인 " : ""}식당이 없어요</p>}
          {food.length > shown.length && <button className="btn btn--sm btn--quiet nb__more" onClick={() => setMore(true)}>식당 {food.length - shown.length}곳 더 보기</button>}
          <p className="nb__sub">편의점</p>
          {store.length ? <ul className="nb__list">{store.slice(0, 2).map((p, i) => <Row key={i} p={p} />)}</ul> : <p className="nb__empty">500m 안에 편의점이 없어요</p>}
          {n?.source === "kakao" && <p className="nb__note">가게 이름을 누르면 카카오맵에서 별점과 영업시간을 볼 수 있어요.</p>}
        </>
      )}
      {onRefresh && <button className="btn btn--sm btn--quiet nb__again" onClick={onRefresh} disabled={finding}><Icon name="map" size={16} /> {finding ? "찾는 중" : "다시 찾기"}</button>}
    </div>
  );
}
