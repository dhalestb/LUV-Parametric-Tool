'use client';

import {useEffect, useState} from 'react';
import './reviewNavigation.css';

export const currentReview = 'b2-2-program';
const stages = {
  's015-coordination': ['3.2 S015.1', 'S015.1 Southern Corner · Stair coordination'],
  's015-1': ['3.2 S015.1', 'S015.1 Southern Corner · Sample desk'],
  s015: ['3.2 S015', 'S015 Southern Corner'],
  [currentReview]: ['3.2 B2.2', 'N072 Waterfront Studio · Program revision'],
  coordination: ['3.1', 'Coordinated architecture'],
  landscape: ['3.2 Stage A', 'Stage A · Inter-cluster landscape'],
  b1: ['3.2 Stage B1', 'B1 · Circulation and cores'],
  'b2-2': ['3.2 B2.2', 'B2.2 · N072 waterfront studio (original)'],
  'b2-1': ['3.2 B2.1', 'B2.1 · N072 presentation'],
  b2: ['3.2 B2 pilot', 'B2 · N072 waterfront pilot'],
  resolution: ['3', 'Schematic architecture and three studies'],
  detail: ['2B.3', '2B.3 · Interior detailing and rendering'],
  interiors: ['2B.2', '2B.2 · Client interiors and gardens'],
  source: ['2B.1', '2B.1 · Source geometry development'],
  campus: ['2B', '2B · Architecture and landscape'],
  refinement: ['2A.1', '2A.1 · Descriptor-driven interiors'],
  development: ['2A', '2A · Developed interiors'],
  investigation: ['1A', 'Architectural investigation'],
  heights: ['1A', 'Inherited height regions'],
} as const;
type Review = keyof typeof stages;
const archive: [string, Review[]][] = [
  ['3.2', ['b2-2', 'b2-1', 'b2']],
  ['3', ['resolution']],
  ['2B', ['detail', 'interiors', 'source', 'campus']],
  ['2A', ['refinement', 'development']],
  ['1A', ['investigation', 'heights']],
];

function readReview(): Review {
  const key = new URLSearchParams(location.search).get('review');
  if (key === null) return currentReview;
  // The old empty value (including ?review=) opened the investigation.
  return Object.prototype.hasOwnProperty.call(stages, key) ? key as Review : 'investigation';
}

function isArchived(key: Review) {
  return archive.some(([, entries]) => entries.includes(key));
}

type Navigation = {review: Review; select: (next: Review) => void; production: string};

export function useReview(): Navigation {
  const [review, setReview] = useState<Review>(readReview);
  useEffect(() => {
    const restore = () => setReview(readReview());
    window.addEventListener('popstate', restore);
    return () => window.removeEventListener('popstate', restore);
  }, []);
  function select(next: Review) {
    if (review === next) return;
    const url = new URL(location.href);
    url.searchParams.set('review', next);
    // Only the interior selectors own these parameters. Back restores their values.
    if (review === 'development' || review === 'refinement') {
      url.searchParams.delete('study');
      url.searchParams.delete('alternative');
    }
    if (!url.hash) url.hash = 'architectural-articulation';
    window.history.pushState(null, '', url);
    setReview(next);
  }
  return {review, select, production: stages[review][0]};
}

export function ReviewNavigation({review, select}: Navigation) {
  const archived = isArchived(review);
  const southern = review === 's015' || review === 's015-1' || review === 's015-coordination';
  const landscape = review === 'landscape' || review === 'b1';
  const [expanded, setExpanded] = useState(archived);
  useEffect(() => { setExpanded(archived); }, [archived, review]);

  function open(key: Review) {
    setExpanded(isArchived(key));
    select(key);
  }
  function choice(key: Review, title: string = stages[key][1]) {
    return <button type="button" key={key} aria-pressed={key === review}
      onClick={() => open(key)}>{title}</button>;
  }
  return <nav aria-label="Articulation workspace" className="aa-reviews">
    <div className="aa-review-groups">
      {choice('coordination', 'Overall Architecture')}
      <button type="button" aria-pressed={landscape}
        onClick={() => open(landscape ? review : 'landscape')}>Landscape and Circulation</button>
      <button type="button" aria-pressed={review === currentReview || southern}
        onClick={() => open(southern ? review : currentReview)}>Current Architectural Studies</button>
      <button type="button" aria-controls="aa-archive" aria-expanded={expanded}
        aria-current={archived ? 'true' : undefined} onClick={() => setExpanded(!expanded)}>
        Development Archive <span aria-hidden="true">{expanded ? '▴' : '▾'}</span>
      </button>
    </div>
    {(review === currentReview || southern) && <div role="group" aria-label="Current Architectural Studies" className="aa-stage-row">
      {choice(currentReview)}{choice('s015')}{choice('s015-1')}{choice('s015-coordination')}
    </div>}
    {landscape && <div role="group" aria-label="Landscape and Circulation" className="aa-stage-row">
      {choice('landscape')}{choice('b1')}
    </div>}
    <div id="aa-archive" hidden={!expanded}>
      {archive.map(([group, keys]) => <div key={group} role="group"
        aria-label={'Production ' + group} className="aa-stage-row">
        <strong>Production {group}</strong>
        <div>{keys.map(key => choice(key))}</div>
      </div>)}
    </div>
  </nav>;
}

