import React, { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import 'styles/ListView.css';

import {useYearEvents} from 'app.hooks';
import { useFilters } from 'app.hooks';
import {getMonthName, getMonthNameFromParam, getMonthNames, getTranslatedMonthName, getTranslatedMonthNameShort} from 'utils';
import ShortDate from 'components/ShortDate/ShortDate';
import FavoriteButton from 'components/FavoriteButton/FavoriteButton';
import TagBadges from 'components/TagBadges/TagBadges';
import { useFavoritesContext } from '../../contexts/FavoritesContext';
import { useTranslation } from 'contexts/LanguageContext';
import { Edit } from 'lucide-react';
import EditEventInlineForm from 'components/EditEventForm/EditEventInlineForm';
import RecordingLink from 'components/RecordingLink/RecordingLink';

const cleanMisc = (misc) => {
  // Remove Closed Captions img tag to avoid duplicates
  return misc.replace(/<img[^>]*alt=["']Closed Captions["'][^>]*>/g, '').trim();
};

const ListView = () => {
  let events = useYearEvents();
  const { filters, toggleTag } = useFilters();
  const { isFavorite } = useFavoritesContext();
  const { t } = useTranslation();

  const handleTagClick = (key, value) => {
    toggleTag(key, value);
  };

  // Sort events based on the selected sort option
  events = events.sort((a, b) => {
    if (filters.sort === 'cfp') {
      if (!a.cfp?.untilDate || !b.cfp?.untilDate) return 0;
      return new Date(a.cfp.untilDate) - new Date(b.cfp.untilDate);
    }
    if (filters.sort === 'attendees') {
      const attendeesA = typeof a.attendees === 'number' ? a.attendees : -1;
      const attendeesB = typeof b.attendees === 'number' ? b.attendees : -1;
      return attendeesB - attendeesA;
    }
    return new Date(a.date[0]) - new Date(b.date[0]);
  });

  const eventsByMonth = events.reduce((acc, cur) => {
    let monthKey;
    if (filters.sort === 'attendees') {
      monthKey = 'attendees';
    } else if (filters.sort === 'cfp' && cur.cfp?.untilDate) {
      monthKey = getMonthName(new Date(cur.cfp.untilDate).getMonth());
    } else {
      monthKey = getMonthName(new Date(cur.date[0]).getMonth());
    }

    if (!acc[monthKey]) {
      acc[monthKey] = [];
    }
    acc[monthKey].push(cur);

    // Only add to next month if it's not CFP sort and has multiple dates
    if (filters.sort !== 'cfp' && filters.sort !== 'attendees' && cur.date.length > 1) {
      const nextMonth = getMonthName(new Date(cur.date[1]).getMonth());
      if (monthKey !== nextMonth) {
        if (!acc[nextMonth]) {
          acc[nextMonth] = [];
        }
        acc[nextMonth].push(cur);
      }
    }
    return acc;
  }, {});

  // Get the month names in the correct order based on sort type
  const monthOrder = filters.sort === 'attendees' ? ['attendees'] : Object.keys(eventsByMonth).sort((a, b) => {
    const monthA = getMonthNames().indexOf(a);
    const monthB = getMonthNames().indexOf(b);
    return monthA - monthB;
  });

  const [editEvent, setEditEvent] = React.useState(null);

  const [searchParams, setSearchParams] = useSearchParams();
  const selectedMonth = getMonthNameFromParam(searchParams.get('month'));
  const monthRefs = useRef({});
  const isFirstRender = useRef(true);

  const scrollToMonth = (month) => {
    monthRefs.current[month]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Scroll to the month of the URL, or to the current month when the list opens without one
  useEffect(() => {
    const month = selectedMonth || (isFirstRender.current ? getMonthName(new Date().getMonth()) : null);
    isFirstRender.current = false;
    if (month) {
      setTimeout(() => scrollToMonth(month), 100);
    }
  }, [selectedMonth]);

  const handleMonthClick = (month) => {
    if (month === selectedMonth) {
      scrollToMonth(month);
      return;
    }
    const newSearchParams = new URLSearchParams(searchParams);
    newSearchParams.set('month', getMonthNames().indexOf(month) + 1);
    setSearchParams(newSearchParams);
  };

  return (
    <>
    {filters.sort !== 'attendees' && monthOrder.length > 1 ? (
      <nav aria-label={t('months.goToMonth')} className="month-navigation">
        {monthOrder.map(month => {
          const monthIndex = getMonthNames().indexOf(month);
          return (
            <button
              aria-current={month === selectedMonth ? 'true' : undefined}
              aria-label={getTranslatedMonthName(monthIndex, t)}
              key={month}
              onClick={() => handleMonthClick(month)}
              type="button"
            >
              {getTranslatedMonthNameShort(monthIndex, t)}
            </button>
          );
        })}
      </nav>
    ) : null}
    <div className="listView">
      {monthOrder.map(month => {
        const monthIndex = getMonthNames().indexOf(month);
        const translatedMonth = getTranslatedMonthName(monthIndex, t);
        
        return (
          <React.Fragment key={month}>
            <h1 ref={element => { monthRefs.current[month] = element; }}>{filters.sort === 'attendees'
              ? t('filters.sortAttendees')
              : filters.sort === 'cfp' 
              ? t('months.monthCfpDeadlines').replace('{month}', translatedMonth)
              : t('months.monthEvents').replace('{month}', translatedMonth)
            }</h1>
            {eventsByMonth[month].map((e, i) => {
            const eventId = `${e.name}-${e.date[0]}`;
            const isFav = isFavorite(eventId);
            return (
              <div className={`event-list-entry ${isFav ? 'favorite-event' : ''}`} key={`${month}_ev_${i}`}>
                <div className="event-details">
                  <div className="event-date-fav">
                    <FavoriteButton event={e} />
                    <ShortDate dates={e.date} />
                  </div>
                <div className="event-list-header">
                  <b>
                    {e.hyperlink ? (
                      <a
                        className="title"
                        href={e.hyperlink}
                        rel="noreferrer"
                        target="_blank"
                      >
                        {e.name}
                      </a>
                    ) : ''}
                  </b>

                    <span>
                      {e.location}
                      {typeof e.attendees === 'number' && (
                        <span className="attendees">
                          {' '} 👥 {e.attendees}
                        </span>
                      )}
                    </span>
                  <span dangerouslySetInnerHTML={{ __html: cleanMisc(e.misc) }} />

                  {(e.sponsoring || e.recordings?.length || e.recording) ? (
                    <span className="event-links">
                      {e.sponsoring ? (
                        <a
                          className="sponsoring"
                          href={e.sponsoring}
                          rel="noreferrer"
                          target="_blank"
                        >
                          💰
                        </a>
                      ) : null}
                      <RecordingLink eventName={e.name} recordings={e.recordings} recording={e.recording} />
                    </span>
                  ) : null}

                  {e.closedCaptions ? (
                    <span>
                      <img
                        alt="Closed Captions"
                        src="https://img.shields.io/static/v1?label=CC&message=Closed%20Captions&color=blue"
                      />
                    </span>
                  ) : null}

                </div>

                </div>
                <TagBadges onTagClick={handleTagClick} tags={e.tags} />
                <button
                  className="edit-inline-btn"
                  title={t('editEvent.button')}
                  aria-label={t('editEvent.button')}
                  onClick={() => setEditEvent(e)}
                  style={{ marginLeft: '1em', background: 'none', border: 'none', cursor: 'pointer' }}
                >
                  <Edit size={18} />
                </button>
              </div>
            );
          })}
          </React.Fragment>
        );
      })}
      {editEvent && (
        <EditEventInlineForm event={editEvent} onClose={() => setEditEvent(null)} />
      )}
    </div>
    </>
  );
};

export default ListView;
