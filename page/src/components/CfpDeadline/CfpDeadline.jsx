import React from 'react';
import { Clock, AlertCircle } from 'lucide-react';
import { isToday, isTomorrow, addDays } from 'date-fns';
import 'styles/CfpDeadline.css';
import { useTranslation } from 'contexts/LanguageContext';
import { getTranslatedMonthName, getUTCDay, getUTCMonth, getUTCYear } from 'utils';

const isInTwoDays = (date) => {
  const twoDaysFromNow = addDays(new Date(), 2);
  return date.getDate() === twoDaysFromNow.getDate() &&
         date.getMonth() === twoDaysFromNow.getMonth() &&
         date.getFullYear() === twoDaysFromNow.getFullYear();
};

const CfpDeadline = ({ until, untilDate }) => {
  const { t } = useTranslation();
  // untilDate is midnight UTC, take the same calendar day in the visitor's time zone
  const date = new Date(getUTCYear(untilDate), getUTCMonth(untilDate), getUTCDay(untilDate));
  const isUrgent = isToday(date);
  const isClosingSoon = isTomorrow(date) || isInTwoDays(date);

  const hasValidDate = !Number.isNaN(date.getTime());
  const translatedUntilDate = hasValidDate
    ? `${date.getDate()}-${getTranslatedMonthName(date.getMonth(), t)}-${date.getFullYear()}`
    : until;

  return (
    <div className={`cfp-deadline ${isUrgent ? 'cfp-urgent' : ''} ${isClosingSoon ? 'cfp-closing-soon' : ''}`}>
      {isUrgent ? (
        <AlertCircle color="#dc2626" size={24} />
      ) : isClosingSoon ? (
        <Clock color="#f59e0b" size={24} />
      ) : (
        <Clock color="green" size={24} />
      )}
      <span>
        {t('cfp.until')} {isToday(date) && ''}
        {isTomorrow(date) && ''}
        {translatedUntilDate}
      </span>
    </div>
  );
};

export default CfpDeadline;