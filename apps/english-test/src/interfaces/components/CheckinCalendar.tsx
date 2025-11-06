import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ViewStyle,
} from 'react-native';
import Colors from '@shared/constants/Colors';
import { Card } from './Card';
import { useCheckinStore } from '@application/store';
import { 
  getKstDateString, 
  addDays, 
  formatDateForDisplay,
  parseKstDateString,
} from '@shared/utils/date';

interface CheckinCalendarProps {
  style?: ViewStyle;
  monthsToShow?: number;
}

export const CheckinCalendar: React.FC<CheckinCalendarProps> = ({
  style,
  monthsToShow = 2,
}) => {
  const { checkedDates, isCheckedIn } = useCheckinStore();
  const [currentMonth, setCurrentMonth] = useState(new Date());

  // 달력 데이터 생성
  const calendarData = useMemo(() => {
    const months = [];
    const today = getKstDateString();
    
    for (let i = 0; i < monthsToShow; i++) {
      const monthDate = new Date(currentMonth);
      monthDate.setMonth(currentMonth.getMonth() - (monthsToShow - 1 - i));
      
      const year = monthDate.getFullYear();
      const month = monthDate.getMonth();
      
      // 해당 월의 첫날과 마지막날
      const firstDay = new Date(year, month, 1);
      const lastDay = new Date(year, month + 1, 0);
      
      // 달력 시작 날짜 (일요일부터 시작)
      const startDate = new Date(firstDay);
      startDate.setDate(startDate.getDate() - firstDay.getDay());
      
      // 달력 종료 날짜 (토요일까지)
      const endDate = new Date(lastDay);
      endDate.setDate(endDate.getDate() + (6 - lastDay.getDay()));
      
      const weeks = [];
      let currentDate = new Date(startDate);
      
      while (currentDate <= endDate) {
        const week = [];
        for (let i = 0; i < 7; i++) {
          const dateString = getKstDateString(currentDate);
          const isCurrentMonth = currentDate.getMonth() === month;
          const isToday = dateString === today;
          const isChecked = isCheckedIn(dateString);
          const isFuture = dateString > today;
          
          week.push({
            date: dateString,
            day: currentDate.getDate(),
            isCurrentMonth,
            isToday,
            isChecked,
            isFuture,
          });
          
          currentDate.setDate(currentDate.getDate() + 1);
        }
        weeks.push(week);
      }
      
      months.push({
        year,
        month,
        monthName: monthDate.toLocaleDateString('ko-KR', { 
          year: 'numeric', 
          month: 'long' 
        }),
        weeks,
      });
    }
    
    return months;
  }, [currentMonth, monthsToShow, checkedDates]);

  const navigateMonth = (direction: 'prev' | 'next') => {
    setCurrentMonth(prev => {
      const newDate = new Date(prev);
      newDate.setMonth(prev.getMonth() + (direction === 'next' ? 1 : -1));
      return newDate;
    });
  };

  const renderDay = (dayData: any) => {
    const dayStyle = [
      styles.day,
      dayData.isCurrentMonth ? styles.currentMonth : styles.otherMonth,
      dayData.isToday && styles.today,
      dayData.isChecked && styles.checkedDay,
      dayData.isFuture && styles.futureDay,
    ];

    const textStyle = [
      styles.dayText,
      dayData.isCurrentMonth ? styles.currentMonthText : styles.otherMonthText,
      dayData.isToday && styles.todayText,
      dayData.isChecked && styles.checkedDayText,
      dayData.isFuture && styles.futureDayText,
    ];

    return (
      <TouchableOpacity
        key={dayData.date}
        style={dayStyle}
        disabled={dayData.isFuture}
        activeOpacity={0.7}
      >
        <Text style={textStyle}>{dayData.day}</Text>
        {dayData.isChecked && (
          <View style={styles.checkMark}>
            <Text style={styles.checkMarkText}>✓</Text>
          </View>
        )}
      </TouchableOpacity>
    );
  };

  return (
    <Card style={[styles.container, style]} padding={16}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigateMonth('prev')}
          style={styles.navButton}
        >
          <Text style={styles.navButtonText}>‹</Text>
        </TouchableOpacity>
        
        <Text style={styles.title}>출석 캘린더</Text>
        
        <TouchableOpacity
          onPress={() => navigateMonth('next')}
          style={styles.navButton}
        >
          <Text style={styles.navButtonText}>›</Text>
        </TouchableOpacity>
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        {calendarData.map((monthData, monthIndex) => (
          <View key={`${monthData.year}-${monthData.month}`} style={styles.month}>
            <Text style={styles.monthTitle}>{monthData.monthName}</Text>
            
            <View style={styles.weekHeader}>
              {['일', '월', '화', '수', '목', '금', '토'].map((day) => (
                <Text key={day} style={styles.weekHeaderText}>
                  {day}
                </Text>
              ))}
            </View>
            
            {monthData.weeks.map((week, weekIndex) => (
              <View key={weekIndex} style={styles.week}>
                {week.map(renderDay)}
              </View>
            ))}
          </View>
        ))}
      </ScrollView>
    </Card>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: Colors.light.background,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 18,
    fontWeight: '600',
    color: Colors.light.text,
  },
  navButton: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: Colors.light.tabIconDefault + '20',
  },
  navButtonText: {
    fontSize: 20,
    fontWeight: 'bold',
    color: Colors.light.tint,
  },
  month: {
    marginBottom: 24,
  },
  monthTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.light.text,
    textAlign: 'center',
    marginBottom: 12,
  },
  weekHeader: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  weekHeaderText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: Colors.light.tabIconDefault,
    textAlign: 'center',
    paddingVertical: 4,
  },
  week: {
    flexDirection: 'row',
    marginBottom: 4,
  },
  day: {
    flex: 1,
    height: 36,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 6,
    margin: 1,
    position: 'relative',
  },
  currentMonth: {
    backgroundColor: 'transparent',
  },
  otherMonth: {
    backgroundColor: 'transparent',
  },
  today: {
    backgroundColor: Colors.light.tint + '20',
    borderWidth: 1,
    borderColor: Colors.light.tint,
  },
  checkedDay: {
    backgroundColor: '#22C55E',
  },
  futureDay: {
    backgroundColor: 'transparent',
  },
  dayText: {
    fontSize: 14,
    fontWeight: '500',
  },
  currentMonthText: {
    color: Colors.light.text,
  },
  otherMonthText: {
    color: Colors.light.tabIconDefault + '60',
  },
  todayText: {
    color: Colors.light.tint,
    fontWeight: '600',
  },
  checkedDayText: {
    color: Colors.light.background,
    fontWeight: '600',
  },
  futureDayText: {
    color: Colors.light.tabIconDefault + '40',
  },
  checkMark: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: Colors.light.background,
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkMarkText: {
    fontSize: 8,
    fontWeight: 'bold',
    color: '#22C55E',
  },
});
