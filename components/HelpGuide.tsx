"use client";

import { useParams } from "next/navigation";
import { useCase } from "@/components/CaseContext";

/**
 * Памятка следователю: как устроена игра. Оформлена как служебная памятка
 * ГУВД — пронумерованные пункты на бумаге, без спойлеров по делу.
 */

const SECTIONS: { title: string; body: React.ReactNode }[] = [
  {
    title: "Карта и выезды",
    body: (
      <>
        <p>На карте отмечены места, которые уже известны по делу. Новые появляются по ходу работы: из разговоров, улик, звонков.</p>
        <p>Каждый выезд занимает <b>20 минут</b> игрового времени. Время идёт только от ваших действий, не от часов.</p>
      </>
    ),
  },
  {
    title: "Осмотр места",
    body: (
      <>
        <p>
          «Обыскать место» — у вас <b>40 секунд</b> на панораму. Крутите вид, смотрите под ноги и по углам. Потом вопрос: «Вы
          заметили улики?» — и список предметов. Каждая проверка — <b>5 минут</b>.
        </p>
        <div className="help-legend">
          <div className="help-legend-row">
            <span className="help-chip is-found">Улика · в папке дела</span>
            <span>есть на месте и относится к делу</span>
          </div>
          <div className="help-legend-row">
            <span className="help-chip">К делу не относится</span>
            <span>предмет есть, но ничего не даёт</span>
          </div>
          <div className="help-legend-row">
            <span className="help-chip is-muted">Не найдено</span>
            <span>такого здесь не было</span>
          </div>
        </div>
        <p>Бывает, что на месте пусто. Это тоже результат: значит, ответы у людей.</p>
      </>
    ),
  },
  {
    title: "Люди",
    body: (
      <>
        <p>
          Откройте человека — перед вами <b>протокол допроса</b>: вопросы по порядку. Ниже — «Спросить про…»: темы, которые
          появляются по ходу дела.
        </p>
        <p>
          <b>Предъявить улику</b> — положить перед ним вещь или документ. <b>Зачитать показания</b> — сказать, что про это говорят
          другие. Люди врут, пока их не прижмёшь фактами; нужная улика может всё изменить.
        </p>
        <p>Разговаривать можно только с тем, кто рядом. Если человек в другом месте — поезжайте к нему.</p>
      </>
    ),
  },
  {
    title: "Экспертиза",
    body: (
      <p>
        Эксперты всегда на связи. <b>Передать на экспертизу</b> — вещи, следы, документы. <b>Обсудить показания</b> — спросить
        мнение специалиста о чужих словах. Заключение эксперта — тоже улика.
      </p>
    ),
  },
  {
    title: "Папка «Улики»",
    body: <p>Всё собранное лежит в папке по разделам: вещественные доказательства, показания, заключения экспертов, справки.</p>,
  },
  {
    title: "Начальство",
    body: <p>Начальник отдела время от времени даёт о себе знать: записка на столе, разговор в коридоре, звонок. Он торопит — и иногда подсказывает, куда смотреть.</p>,
  },
  {
    title: "Ежедневник",
    body: <p>Каждое действие записывается с игровым днём и часом. Любой ответ можно перечитать, есть поиск по словам.</p>,
  },
  {
    title: "Обвинение",
    body: (
      <>
        <p>Раздел откроется, когда материалов будет достаточно. Обвинение в два шага:</p>
        <ol className="help-steps">
          <li>Назовите организатора и подкрепите обвинение уликами.</li>
          <li>Определите роль каждого из остальных фигурантов.</li>
        </ol>
        <p>Если обвинение не принято, работайте дальше и пробуйте снова. Когда дело закрыто — откроется разбор: как всё было на самом деле.</p>
      </>
    ),
  },
];

const TIPS = [
  "Первая версия — чаще всего чужая. Проверяйте её, а не доказывайте.",
  "Сверяйте время: кто где был в тот вечер — главный вопрос любого алиби.",
  "Если человек сказал «не знаю» — вернитесь к нему с уликой.",
];

export default function HelpGuide() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const hasTutorial = !!useCase().tutorial;
  const restartTutorial = () => {
    try {
      window.localStorage.removeItem(`tutorial:${sessionId}`);
    } catch {}
    window.location.reload();
  };
  return (
    <div className="help">
      <div className="help-sheet">
        <header className="help-head">
          <div className="help-org">ГУВД г. Алматы · Следственный отдел</div>
          <h2 className="help-title">Памятка следователю</h2>
          <div className="help-meta">Для служебного пользования</div>
        </header>
        {hasTutorial && (
          <p style={{ textAlign: "center", margin: "0 0 18px" }}>
            <button className="btn" onClick={restartTutorial}>
              Показать подсказки обучения заново
            </button>
          </p>
        )}

        <ol className="help-list">
          {SECTIONS.map((s, i) => (
            <li key={s.title} className="help-item">
              <span className="help-num">{i + 1}</span>
              <div>
                <h3 className="help-item-title">{s.title}</h3>
                <div className="help-item-body">{s.body}</div>
              </div>
            </li>
          ))}
        </ol>

        <aside className="help-tips">
          <div className="help-tips-label">От начальника отдела</div>
          <ul>
            {TIPS.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </aside>
      </div>
    </div>
  );
}
