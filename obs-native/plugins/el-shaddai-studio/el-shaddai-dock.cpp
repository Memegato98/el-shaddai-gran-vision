#include "el-shaddai-dock.hpp"
#include "el-shaddai-lan-server.hpp"
#include "el-shaddai-qr.hpp"

#include <obs-module.h>
#include <obs-frontend-api.h>
#include <nlohmann/json.hpp>

#include <QApplication>
#include <QClipboard>
#include <QDialog>
#include <QDir>
#include <QFile>
#include <QGridLayout>
#include <QHBoxLayout>
#include <QJsonArray>
#include <QJsonDocument>
#include <QNetworkReply>
#include <QNetworkRequest>
#include <QRegularExpression>
#include <QScrollArea>
#include <QStandardPaths>
#include <QVBoxLayout>
#include <fstream>

ElShaddaiDock::ElShaddaiDock(ElShaddaiLanServer *server, QWidget *parent)
  : QWidget(parent), server_(server) {
  setMinimumWidth(340);
  loadDataset();
  loadCustomVerses();
  loadCustomHymns();
  loadStyle();
  loadLowerThirds();
  loadRundown();
  countdownTimer_ = new QTimer(this);
  countdownTimer_->setInterval(1000);
  connect(countdownTimer_, &QTimer::timeout, this, &ElShaddaiDock::onTimerTick);
  netMgr_ = new QNetworkAccessManager(this);
  prayerPollTimer_ = new QTimer(this);
  prayerPollTimer_->setInterval(4000);
  connect(prayerPollTimer_, &QTimer::timeout, this, &ElShaddaiDock::pollRemotePrayers);
  prayerPollTimer_->start();
  setupUi();
  filterVerses();
  filterHymns();
  refreshLowerThirdsList();
  refreshRundownList();
  updateQrCode();
  updatePrayerQrPreview();
  emitCurrentPayload();
}

void ElShaddaiDock::loadDataset() {
  char *dataPath = obs_module_file("el-shaddai-data.json");
  if (!dataPath) return;

  std::ifstream in(dataPath, std::ios::binary);
  bfree(dataPath);
  if (!in.is_open()) return;

  try {
    nlohmann::json root;
    in >> root;

    if (root.contains("bibles") && root["bibles"].is_array()) {
      for (const auto &b : root["bibles"]) {
        BibleVersionItem item;
        item.id = b.value("id", 0);
        item.code = QString::fromStdString(b.value("code", ""));
        item.name = QString::fromStdString(b.value("name", ""));
        bibles_.push_back(item);
      }
    }

    if (root.contains("verses") && root["verses"].is_array()) {
      verses_.reserve(root["verses"].size());
      for (const auto &v : root["verses"]) {
        BibleVerseItem item;
        item.id = v.value("id", 0);
        item.bibleId = v.value("bible_id", 0);
        item.bookName = QString::fromStdString(v.value("book_name", ""));
        item.chapter = v.value("chapter", 0);
        item.verse = v.value("verse", 0);
        item.text = QString::fromStdString(v.value("text", ""));
        item.searchKey =
          QString("%1 %2:%3 %4")
            .arg(item.bookName)
            .arg(item.chapter)
            .arg(item.verse)
            .arg(item.text)
            .toLower();
        verses_.push_back(std::move(item));
      }
    }

    if (root.contains("hymns") && root["hymns"].is_array()) {
      for (const auto &h : root["hymns"]) {
        HymnItem item;
        item.id = h.value("id", 0);
        item.number = h["number"].is_number_integer() ? h["number"].get<int>() : 0;
        item.title = QString::fromStdString(h.value("title", ""));
        item.category = QString::fromStdString(h.value("category", ""));
        const std::string slidesRaw = h.value("slides_json", "[]");
        auto slidesJson = nlohmann::json::parse(slidesRaw, nullptr, false);
        if (slidesJson.is_array()) {
          for (const auto &sl : slidesJson) {
            HymnSlideItem s;
            s.label = QString::fromStdString(sl.value("label", "Estrofa"));
            if (sl.contains("lines") && sl["lines"].is_array()) {
              for (const auto &ln : sl["lines"]) {
                s.lines.append(QString::fromStdString(ln.get<std::string>()));
              }
            }
            item.slides.push_back(std::move(s));
          }
        }
        hymns_.push_back(std::move(item));
      }
    }

    if (root.contains("lowerThirds") && root["lowerThirds"].is_array()) {
      for (const auto &lt : root["lowerThirds"]) {
        LowerThirdItem item;
        item.title = QString::fromStdString(lt.value("title", ""));
        item.subtitle = QString::fromStdString(lt.value("subtitle", ""));
        lowerThirds_.push_back(item);
      }
    }
  } catch (...) {
    blog(LOG_WARNING, "[el-shaddai-studio] Error parsing el-shaddai-data.json");
  }
}

void ElShaddaiDock::setupUi() {
  auto *mainLayout = new QVBoxLayout(this);
  mainLayout->setContentsMargins(6, 6, 6, 6);
  mainLayout->setSpacing(6);

  auto *topRow = new QHBoxLayout();
  auto *titleLbl = new QLabel("EL SHADDAI GRAN VISIÓN", this);
  titleLbl->setStyleSheet("font-weight: bold; color: #D4AF37;");
  auto *clearBtn = new QPushButton("Quitar de Pantalla", this);
  clearBtn->setStyleSheet(
    "background-color: #991B1B; color: white; font-weight: bold; padding: 4px 10px; border-radius: 4px;");
  connect(clearBtn, &QPushButton::clicked, this, &ElShaddaiDock::clearScreen);
  topRow->addWidget(titleLbl);
  topRow->addStretch();
  topRow->addWidget(clearBtn);
  mainLayout->addLayout(topRow);

  tabs_ = new QTabWidget(this);

  // Tab 1: En Vivo (Orden del Culto + Timer)
  auto *liveScroll = new QScrollArea(this);
  liveScroll->setWidgetResizable(true);
  liveScroll->setFrameShape(QFrame::NoFrame);
  auto *livePage = new QWidget(liveScroll);
  auto *liveLayout = new QVBoxLayout(livePage);
  liveLayout->setContentsMargins(4, 4, 4, 4);
  liveLayout->setSpacing(6);

  liveLayout->addWidget(new QLabel("<b>Orden del Culto:</b>", livePage));
  auto *ordAddRow = new QHBoxLayout();
  auto *addVerseOrdBtn = new QPushButton("+ Verso", livePage);
  auto *addHymnOrdBtn = new QPushButton("+ Himno", livePage);
  auto *addLtOrdBtn = new QPushButton("+ Título", livePage);
  auto *addSceneOrdBtn = new QPushButton("+ Escena", livePage);
  ordAddRow->addWidget(addVerseOrdBtn);
  ordAddRow->addWidget(addHymnOrdBtn);
  ordAddRow->addWidget(addLtOrdBtn);
  ordAddRow->addWidget(addSceneOrdBtn);

  rundownList_ = new QListWidget(livePage);
  rundownList_->setMinimumHeight(110);
  rundownList_->setMaximumHeight(165);
  connect(rundownList_, &QListWidget::itemClicked, this, [this](QListWidgetItem *item) {
    activateRundownIndex(item->data(Qt::UserRole).toInt());
  });

  auto *ordNavRow = new QHBoxLayout();
  auto *prevOrdBtn = new QPushButton("← Anterior", livePage);
  auto *nextOrdBtn = new QPushButton("Siguiente →", livePage);
  nextOrdBtn->setStyleSheet("background-color: #00A3FF; color: white; font-weight: bold; padding: 5px;");
  auto *delOrdBtn = new QPushButton("Quitar", livePage);
  ordNavRow->addWidget(prevOrdBtn);
  ordNavRow->addWidget(nextOrdBtn);
  ordNavRow->addWidget(delOrdBtn);

  connect(addVerseOrdBtn, &QPushButton::clicked, this, [this]() {
    if (activeVerseId_ <= 0) return;
    for (const auto &v : verses_) {
      if (v.id == activeVerseId_) {
        RundownItem r;
        r.kind = "verse";
        r.verseId = v.id;
        r.label = QString("Biblia: %1 %2:%3").arg(v.bookName).arg(v.chapter).arg(v.verse);
        rundown_.push_back(r);
        saveRundown();
        refreshRundownList();
        break;
      }
    }
  });
  connect(addHymnOrdBtn, &QPushButton::clicked, this, [this]() {
    if (activeHymnIndex_ < 0 || activeHymnIndex_ >= static_cast<int>(hymns_.size())) return;
    const int sIdx = activeSlideIndex_ >= 0 ? activeSlideIndex_ : 0;
    const auto &h = hymns_[activeHymnIndex_];
    if (sIdx >= static_cast<int>(h.slides.size())) return;
    RundownItem r;
    r.kind = "hymn";
    r.hymnIndex = activeHymnIndex_;
    r.slideIndex = sIdx;
    r.label = QString("Himno: %1 (%2)").arg(h.title, h.slides[sIdx].label);
    rundown_.push_back(r);
    saveRundown();
    refreshRundownList();
  });
  connect(addLtOrdBtn, &QPushButton::clicked, this, [this]() {
    if (activeLowerThirdIndex_ < 0 || activeLowerThirdIndex_ >= static_cast<int>(lowerThirds_.size())) return;
    RundownItem r;
    r.kind = "lt";
    r.ltIndex = activeLowerThirdIndex_;
    r.label = QString("Título: %1").arg(lowerThirds_[activeLowerThirdIndex_].title);
    rundown_.push_back(r);
    saveRundown();
    refreshRundownList();
  });
  connect(addSceneOrdBtn, &QPushButton::clicked, this, [this]() {
    obs_source_t *src = obs_frontend_get_current_scene();
    if (!src) return;
    const QString sName = QString::fromUtf8(obs_source_get_name(src));
    obs_source_release(src);
    RundownItem r;
    r.kind = "scene";
    r.sceneName = sName;
    r.label = QString("Escena OBS: %1").arg(sName);
    rundown_.push_back(r);
    saveRundown();
    refreshRundownList();
  });
  connect(prevOrdBtn, &QPushButton::clicked, this, &ElShaddaiDock::rundownPrev);
  connect(nextOrdBtn, &QPushButton::clicked, this, &ElShaddaiDock::rundownNext);
  connect(delOrdBtn, &QPushButton::clicked, this, [this]() {
    const int row = rundownList_->currentRow();
    if (row >= 0 && row < static_cast<int>(rundown_.size())) {
      rundown_.erase(rundown_.begin() + row);
      if (activeRundownIndex_ >= static_cast<int>(rundown_.size())) activeRundownIndex_ = -1;
      saveRundown();
      refreshRundownList();
    }
  });

  liveLayout->addLayout(ordAddRow);
  liveLayout->addWidget(rundownList_);
  liveLayout->addLayout(ordNavRow);

  liveLayout->addWidget(new QLabel("<b>Temporizador / Cuenta Regresiva:</b>", livePage));
  timerLabelInput_ = new QLineEdit("El culto inicia en", livePage);
  auto *tCfgRow = new QHBoxLayout();
  timerMinutesSpin_ = new QSpinBox(livePage);
  timerMinutesSpin_->setRange(1, 180);
  timerMinutesSpin_->setValue(5);
  timerMinutesSpin_->setSuffix(" min");
  timerModeCombo_ = new QComboBox(livePage);
  timerModeCombo_->addItem("Cuenta Regresiva", false);
  timerModeCombo_->addItem("Cronómetro Púlpito", true);
  timerSizeCombo_ = new QComboBox(livePage);
  timerSizeCombo_->addItem("Tam: Pequeño", 0.75);
  timerSizeCombo_->addItem("Tam: Mediano", 1.0);
  timerSizeCombo_->addItem("Tam: Grande", 1.35);
  timerSizeCombo_->addItem("Tam: Extra", 1.7);
  const int tsIdx = timerSizeCombo_->findData(timerScale_);
  timerSizeCombo_->setCurrentIndex(tsIdx >= 0 ? tsIdx : 1);
  connect(timerSizeCombo_, QOverload<int>::of(&QComboBox::currentIndexChanged), this, [this]() {
    timerScale_ = timerSizeCombo_->currentData().toDouble();
    saveStyle();
    emitCurrentPayload();
  });
  tCfgRow->addWidget(timerMinutesSpin_);
  tCfgRow->addWidget(timerModeCombo_, 1);
  tCfgRow->addWidget(timerSizeCombo_);

  timerOverlayCheck_ = new QCheckBox("Mostrar en Overlay (además de Proyector/Remoto)", livePage);
  timerOverlayCheck_->setChecked(true);
  timerDisplayLbl_ = new QLabel("05:00", livePage);
  timerDisplayLbl_->setAlignment(Qt::AlignCenter);
  timerDisplayLbl_->setStyleSheet("font-size: 20px; font-weight: bold; color: #00E5FF; padding: 2px;");

  auto *tBtnRow = new QHBoxLayout();
  auto *tStartBtn = new QPushButton("Iniciar / Pausar", livePage);
  tStartBtn->setStyleSheet("background-color: #00A3FF; color: white; font-weight: bold;");
  auto *tResetBtn = new QPushButton("Reiniciar", livePage);
  auto *tHideBtn = new QPushButton("Ocultar", livePage);
  tBtnRow->addWidget(tStartBtn);
  tBtnRow->addWidget(tResetBtn);
  tBtnRow->addWidget(tHideBtn);

  connect(tStartBtn, &QPushButton::clicked, this, [this]() {
    timerCountUp_ = timerModeCombo_->currentData().toBool();
    if (!timerActive_) {
      timerInitialSeconds_ = timerMinutesSpin_->value() * 60;
      timerSeconds_ = timerCountUp_ ? 0 : timerInitialSeconds_;
      timerActive_ = true;
      timerEnded_ = false;
    }
    timerRunning_ = !timerRunning_;
    if (timerRunning_) countdownTimer_->start();
    else countdownTimer_->stop();
    timerDisplayLbl_->setText(formatSeconds(timerSeconds_));
    emitCurrentPayload();
  });
  connect(tResetBtn, &QPushButton::clicked, this, [this]() {
    timerCountUp_ = timerModeCombo_->currentData().toBool();
    timerInitialSeconds_ = timerMinutesSpin_->value() * 60;
    timerSeconds_ = timerCountUp_ ? 0 : timerInitialSeconds_;
    timerActive_ = true;
    timerEnded_ = false;
    timerDisplayLbl_->setText(formatSeconds(timerSeconds_));
    emitCurrentPayload();
  });
  connect(tHideBtn, &QPushButton::clicked, this, [this]() {
    timerRunning_ = false;
    timerActive_ = false;
    timerEnded_ = false;
    countdownTimer_->stop();
    emitCurrentPayload();
  });
  connect(timerOverlayCheck_, &QCheckBox::toggled, this, [this]() { emitCurrentPayload(); });

  auto *tPosGrid = new QGridLayout();
  struct PosOpt { const char *label; const char *key; int r; int c; };
  const PosOpt tOpts[] = {
    {"Sup. Izq.", "top-left", 0, 0},
    {"Sup. Centro", "top-center", 0, 1},
    {"Sup. Der.", "top-right", 0, 2},
    {"Inf. Izq.", "bottom-left", 1, 0},
    {"Centro", "center", 1, 1},
    {"Inf. Der.", "bottom-right", 1, 2},
  };
  auto refreshTimerPosBtns = [this]() {
    for (QPushButton *b : timerPosButtons_) {
      const bool active = (b->property("tpos").toString() == timerPosition_);
      b->setStyleSheet(active
        ? "background-color: #00A3FF; color: white; font-weight: bold; padding: 4px;"
        : "padding: 4px;");
    }
  };
  for (const auto &opt : tOpts) {
    auto *btn = new QPushButton(opt.label, livePage);
    btn->setProperty("tpos", QString(opt.key));
    connect(btn, &QPushButton::clicked, this, [this, opt, refreshTimerPosBtns]() {
      timerPosition_ = opt.key;
      refreshTimerPosBtns();
      saveStyle();
      emitCurrentPayload();
    });
    timerPosButtons_.append(btn);
    tPosGrid->addWidget(btn, opt.r, opt.c);
  }
  refreshTimerPosBtns();

  liveLayout->addWidget(timerLabelInput_);
  liveLayout->addLayout(tCfgRow);
  liveLayout->addWidget(timerOverlayCheck_);
  liveLayout->addWidget(timerDisplayLbl_);
  liveLayout->addLayout(tBtnRow);
  liveLayout->addLayout(tPosGrid);
  liveLayout->addStretch();
  liveScroll->setWidget(livePage);
  tabs_->addTab(liveScroll, "En Vivo");

  // Tab 2: Biblias (con edición independiente de versículos y textos)
  auto *biblePage = new QWidget(this);
  auto *bibleLayout = new QVBoxLayout(biblePage);
  bibleSelect_ = new QComboBox(biblePage);
  for (const auto &b : bibles_) {
    bibleSelect_->addItem(QString("%1 — %2").arg(b.code, b.name), b.id);
  }
  bibleSearch_ = new QLineEdit(biblePage);
  bibleSearch_->setPlaceholderText("Buscar cita o texto (ej. Juan 3:16)...");
  bibleList_ = new QListWidget(biblePage);
  connect(bibleSelect_, QOverload<int>::of(&QComboBox::currentIndexChanged), this,
          &ElShaddaiDock::filterVerses);
  connect(bibleSearch_, &QLineEdit::textChanged, this, &ElShaddaiDock::filterVerses);
  connect(bibleList_, &QListWidget::itemClicked, this, [this](QListWidgetItem *item) {
    const int vId = item->data(Qt::UserRole).toInt();
    customVerseActive_ = false;
    for (const auto &v : verses_) {
      if (v.id == vId) {
        bibleRefEdit_->setText(QString("%1 %2:%3").arg(v.bookName).arg(v.chapter).arg(v.verse));
        bibleTextEdit_->setPlainText(v.text);
        break;
      }
    }
    if (activeVerseId_ == vId) {
      activeVerseId_ = -1;
    } else {
      activeVerseId_ = vId;
      activeHymnIndex_ = -1;
      activeSlideIndex_ = -1;
    }
    emitCurrentPayload();
  });

  auto *editorLbl = new QLabel("<b>Editor Independiente de Texto Bíblico:</b>", biblePage);
  bibleRefEdit_ = new QLineEdit(biblePage);
  bibleRefEdit_->setPlaceholderText("Cita / Referencia (ej. Salmos 23:1)");
  bibleTextEdit_ = new QPlainTextEdit(biblePage);
  bibleTextEdit_->setPlaceholderText("Edita aquí el texto bíblico o escribe un texto libre...");
  bibleTextEdit_->setMaximumHeight(74);

  auto *editorBtns = new QHBoxLayout();
  auto *projEditedBtn = new QPushButton("Proyectar Editado", biblePage);
  projEditedBtn->setStyleSheet("background-color: #00A3FF; color: white; font-weight: bold; padding: 4px 8px;");
  auto *saveVerseBtn = new QPushButton("Guardar en Biblia", biblePage);
  auto *newVerseBtn = new QPushButton("Nuevo Texto", biblePage);

  connect(projEditedBtn, &QPushButton::clicked, this, [this]() {
    const QString ref = bibleRefEdit_->text().trimmed();
    const QString txt = bibleTextEdit_->toPlainText().trimmed();
    if (txt.isEmpty()) return;
    customVerseActive_ = true;
    customVerseRef_ = ref.isEmpty() ? QString("Texto Bíblico") : ref;
    customVerseText_ = txt;
    activeVerseId_ = -1;
    activeHymnIndex_ = -1;
    activeSlideIndex_ = -1;
    emitCurrentPayload();
  });

  connect(saveVerseBtn, &QPushButton::clicked, this, [this]() {
    const QString txt = bibleTextEdit_->toPlainText().trimmed();
    if (txt.isEmpty()) return;
    if (activeVerseId_ > 0) {
      for (auto &v : verses_) {
        if (v.id == activeVerseId_) {
          v.text = txt;
          v.searchKey = QString("%1 %2:%3 %4").arg(v.bookName).arg(v.chapter).arg(v.verse).arg(v.text).toLower();
          saveCustomVerses();
          filterVerses();
          customVerseActive_ = false;
          emitCurrentPayload();
          return;
        }
      }
    }
  });

  connect(newVerseBtn, &QPushButton::clicked, this, [this]() {
    const QString ref = bibleRefEdit_->text().trimmed();
    const QString txt = bibleTextEdit_->toPlainText().trimmed();
    if (ref.isEmpty() || txt.isEmpty()) return;
    int maxId = 900000;
    for (const auto &v : verses_) {
      if (v.id >= maxId) maxId = v.id + 1;
    }
    BibleVerseItem item;
    item.id = maxId;
    item.bibleId = bibleSelect_->currentData().toInt();
    item.bookName = ref;
    item.chapter = 1;
    item.verse = 1;
    item.text = txt;
    item.searchKey = QString("%1 %2").arg(ref, txt).toLower();
    verses_.insert(verses_.begin(), item);
    saveCustomVerses();
    filterVerses();
    activeVerseId_ = item.id;
    customVerseActive_ = false;
    activeHymnIndex_ = -1;
    activeSlideIndex_ = -1;
    emitCurrentPayload();
  });

  editorBtns->addWidget(projEditedBtn);
  editorBtns->addWidget(saveVerseBtn);
  editorBtns->addWidget(newVerseBtn);

  bibleLayout->addWidget(bibleSelect_);
  bibleLayout->addWidget(bibleSearch_);
  bibleLayout->addWidget(bibleList_);
  bibleLayout->addWidget(editorLbl);
  bibleLayout->addWidget(bibleRefEdit_);
  bibleLayout->addWidget(bibleTextEdit_);
  bibleLayout->addLayout(editorBtns);
  tabs_->addTab(biblePage, "Biblias");

  // Tab 3: Himnario
  auto *hymnPage = new QWidget(this);
  auto *hymnLayout = new QVBoxLayout(hymnPage);
  auto *hymnTopRow = new QHBoxLayout();
  hymnSearch_ = new QLineEdit(hymnPage);
  hymnSearch_->setPlaceholderText("Buscar himno por número o título...");
  auto *newHymnBtn = new QPushButton("+ Himno", hymnPage);
  connect(newHymnBtn, &QPushButton::clicked, this, &ElShaddaiDock::openNewHymnDialog);
  hymnTopRow->addWidget(hymnSearch_, 1);
  hymnTopRow->addWidget(newHymnBtn);

  hymnList_ = new QListWidget(hymnPage);
  slideList_ = new QListWidget(hymnPage);
  slideList_->setMaximumHeight(150);
  auto *slideNavRow = new QHBoxLayout();
  auto *prevSlideBtn = new QPushButton("← Estrofa Ant.", hymnPage);
  auto *nextSlideBtn = new QPushButton("Estrofa Sig. →", hymnPage);
  nextSlideBtn->setStyleSheet("background-color: #00A3FF; color: white; font-weight: bold;");
  connect(prevSlideBtn, &QPushButton::clicked, this, &ElShaddaiDock::prevHymnSlide);
  connect(nextSlideBtn, &QPushButton::clicked, this, &ElShaddaiDock::nextHymnSlide);
  slideNavRow->addWidget(prevSlideBtn);
  slideNavRow->addWidget(nextSlideBtn);

  connect(hymnSearch_, &QLineEdit::textChanged, this, &ElShaddaiDock::filterHymns);
  connect(hymnList_, &QListWidget::itemClicked, this, [this](QListWidgetItem *item) {
    const int idx = item->data(Qt::UserRole).toInt();
    activeHymnIndex_ = idx;
    activeSlideIndex_ = -1;
    slideList_->clear();
    if (idx >= 0 && idx < static_cast<int>(hymns_.size())) {
      const auto &h = hymns_[idx];
      for (int i = 0; i < static_cast<int>(h.slides.size()); ++i) {
        auto *si = new QListWidgetItem(
          QString("%1: %2").arg(h.slides[i].label, h.slides[i].lines.join(" / ")));
        si->setData(Qt::UserRole, i);
        slideList_->addItem(si);
      }
    }
  });
  connect(slideList_, &QListWidget::itemClicked, this, [this](QListWidgetItem *item) {
    const int sIdx = item->data(Qt::UserRole).toInt();
    if (activeSlideIndex_ == sIdx) {
      activeSlideIndex_ = -1;
    } else {
      activeSlideIndex_ = sIdx;
      activeVerseId_ = -1;
    }
    emitCurrentPayload();
  });
  hymnLayout->addLayout(hymnTopRow);
  hymnLayout->addWidget(hymnList_);
  hymnLayout->addWidget(slideList_);
  hymnLayout->addLayout(slideNavRow);
  tabs_->addTab(hymnPage, "Himnario");

  // Tab 4: Títulos, Cintillo y Peticiones
  auto *ltScroll = new QScrollArea(this);
  ltScroll->setWidgetResizable(true);
  ltScroll->setFrameShape(QFrame::NoFrame);
  auto *ltPage = new QWidget(ltScroll);
  auto *ltLayout = new QVBoxLayout(ltPage);
  ltLayout->setContentsMargins(4, 4, 4, 4);
  ltLayout->addWidget(new QLabel("<b>Títulos (Lower Thirds):</b>", ltPage));
  ltList_ = new QListWidget(ltPage);
  ltList_->setMaximumHeight(110);
  ltTitleInput_ = new QLineEdit(ltPage);
  ltTitleInput_->setPlaceholderText("Título (ej. Pastor Principal)");
  ltSubInput_ = new QLineEdit(ltPage);
  ltSubInput_->setPlaceholderText("Subtítulo (ej. Mensaje de Hoy)");
  auto *ltBtnRow = new QHBoxLayout();
  auto *addLtBtn = new QPushButton("+ Agregar", ltPage);
  auto *delLtBtn = new QPushButton("Borrar", ltPage);
  delLtBtn->setStyleSheet("background-color: #7F1D1D; color: white;");
  auto *clearLtBtn = new QPushButton("Quitar de Pantalla", ltPage);
  ltBtnRow->addWidget(addLtBtn);
  ltBtnRow->addWidget(delLtBtn);
  ltBtnRow->addWidget(clearLtBtn);

  auto *ltStyleRow = new QHBoxLayout();
  ltColorCombo_ = new QComboBox(ltPage);
  ltColorCombo_->addItem("Color: Cyan", "cyan");
  ltColorCombo_->addItem("Color: Dorado", "gold");
  ltColorCombo_->addItem("Color: Rojo Vivo", "red");
  ltColorCombo_->addItem("Color: Esmeralda", "emerald");
  ltColorCombo_->addItem("Color: Blanco", "white");
  const int ltcIdx = ltColorCombo_->findData(ltColor_);
  ltColorCombo_->setCurrentIndex(ltcIdx >= 0 ? ltcIdx : 0);

  ltAnimCombo_ = new QComboBox(ltPage);
  ltAnimCombo_->addItem("Anim: Deslizar Arriba", "slide-up");
  ltAnimCombo_->addItem("Anim: Deslizar Izq.", "slide-left");
  ltAnimCombo_->addItem("Anim: Zoom Suave", "zoom");
  ltAnimCombo_->addItem("Anim: Desvanecer", "fade");
  const int ltaIdx = ltAnimCombo_->findData(ltAnimation_);
  ltAnimCombo_->setCurrentIndex(ltaIdx >= 0 ? ltaIdx : 0);

  auto applyLtStyle = [this]() {
    ltColor_ = ltColorCombo_->currentData().toString();
    ltAnimation_ = ltAnimCombo_->currentData().toString();
    saveStyle();
    emitCurrentPayload();
  };
  connect(ltColorCombo_, QOverload<int>::of(&QComboBox::currentIndexChanged), this, applyLtStyle);
  connect(ltAnimCombo_, QOverload<int>::of(&QComboBox::currentIndexChanged), this, applyLtStyle);
  ltStyleRow->addWidget(ltColorCombo_);
  ltStyleRow->addWidget(ltAnimCombo_);

  connect(addLtBtn, &QPushButton::clicked, this, [this]() {
    if (ltTitleInput_->text().trimmed().isEmpty()) return;
    lowerThirds_.push_back({ltTitleInput_->text().trimmed(), ltSubInput_->text().trimmed(), false});
    ltTitleInput_->clear();
    ltSubInput_->clear();
    saveLowerThirds();
    refreshLowerThirdsList();
  });
  connect(delLtBtn, &QPushButton::clicked, this, [this]() {
    int row = ltList_->currentRow();
    if (row < 0 && activeLowerThirdIndex_ >= 0) row = activeLowerThirdIndex_;
    if (row < 0 || row >= static_cast<int>(lowerThirds_.size())) return;
    lowerThirds_.erase(lowerThirds_.begin() + row);
    if (activeLowerThirdIndex_ == row) {
      activeLowerThirdIndex_ = -1;
    } else if (activeLowerThirdIndex_ > row) {
      --activeLowerThirdIndex_;
    }
    saveLowerThirds();
    refreshLowerThirdsList();
    emitCurrentPayload();
  });
  connect(clearLtBtn, &QPushButton::clicked, this, [this]() {
    activeLowerThirdIndex_ = -1;
    refreshLowerThirdsList();
    emitCurrentPayload();
  });
  connect(ltList_, &QListWidget::itemClicked, this, [this](QListWidgetItem *item) {
    const int idx = item->data(Qt::UserRole).toInt();
    activeLowerThirdIndex_ = (activeLowerThirdIndex_ == idx) ? -1 : idx;
    refreshLowerThirdsList();
    emitCurrentPayload();
  });
  ltLayout->addWidget(ltList_);
  ltLayout->addWidget(ltTitleInput_);
  ltLayout->addWidget(ltSubInput_);
  ltLayout->addLayout(ltBtnRow);
  ltLayout->addLayout(ltStyleRow);

  ltLayout->addWidget(new QLabel("<b>Cintillo / Ticker de Anuncios:</b>", ltPage));
  tickerInput_ = new QLineEdit(ltPage);
  tickerInput_->setPlaceholderText("Ej: Bienvenidos a Iglesia El Shaddai • Culto de Oración Miércoles 7 PM");
  auto *tkBtnRow = new QHBoxLayout();
  tickerToggleBtn_ = new QPushButton("Activar Cintillo", ltPage);
  auto *tickerClearBtn = new QPushButton("Borrar Cintillo", ltPage);
  tickerClearBtn->setStyleSheet("background-color: #7F1D1D; color: white;");
  tkBtnRow->addWidget(tickerToggleBtn_, 1);
  tkBtnRow->addWidget(tickerClearBtn);
  connect(tickerToggleBtn_, &QPushButton::clicked, this, [this]() {
    tickerText_ = tickerInput_->text().trimmed();
    if (tickerText_.isEmpty() && !tickerActive_) return;
    tickerActive_ = !tickerActive_;
    tickerToggleBtn_->setText(tickerActive_ ? "Desactivar Cintillo" : "Activar Cintillo");
    tickerToggleBtn_->setStyleSheet(tickerActive_ ? "background-color: #991B1B; color: white; font-weight: bold;" : "");
    emitCurrentPayload();
  });
  connect(tickerClearBtn, &QPushButton::clicked, this, [this]() {
    tickerActive_ = false;
    tickerText_.clear();
    tickerInput_->clear();
    tickerToggleBtn_->setText("Activar Cintillo");
    tickerToggleBtn_->setStyleSheet("");
    emitCurrentPayload();
  });
  ltLayout->addWidget(tickerInput_);
  ltLayout->addLayout(tkBtnRow);

  ltLayout->addWidget(new QLabel("<b>Cola de Peticiones y Visitas:</b>", ltPage));
  prayerList_ = new QListWidget(ltPage);
  prayerList_->setMaximumHeight(95);
  auto *prayerBtns = new QHBoxLayout();
  auto *projPrayerBtn = new QPushButton("Proyectar Título", ltPage);
  projPrayerBtn->setStyleSheet("background-color: #00A3FF; color: white; font-weight: bold;");
  auto *delPrayerBtn = new QPushButton("Borrar", ltPage);
  delPrayerBtn->setStyleSheet("background-color: #7F1D1D; color: white;");
  auto *clearPrayerBtn = new QPushButton("Vaciar Cola", ltPage);
  prayerBtns->addWidget(projPrayerBtn);
  prayerBtns->addWidget(delPrayerBtn);
  prayerBtns->addWidget(clearPrayerBtn);
  connect(projPrayerBtn, &QPushButton::clicked, this, [this]() {
    int r = prayerList_->currentRow();
    if (r < 0 && prayerList_->count() > 0) r = 0;
    if (r < 0) return;
    QListWidgetItem *it = prayerList_->item(r);
    const QString name = it->data(Qt::UserRole).toString();
    const QString msg = it->data(Qt::UserRole + 1).toString();
    lowerThirds_.push_back({name, msg, false});
    activeLowerThirdIndex_ = static_cast<int>(lowerThirds_.size()) - 1;
    saveLowerThirds();
    refreshLowerThirdsList();
    emitCurrentPayload();
  });
  connect(delPrayerBtn, &QPushButton::clicked, this, [this]() {
    int r = prayerList_->currentRow();
    if (r < 0 && prayerList_->count() > 0) r = 0;
    if (r >= 0) {
      QListWidgetItem *it = prayerList_->takeItem(r);
      const QString name = it->data(Qt::UserRole).toString();
      const QString msg = it->data(Qt::UserRole + 1).toString();
      delete it;
      if (activeLowerThirdIndex_ >= 0 &&
          activeLowerThirdIndex_ < static_cast<int>(lowerThirds_.size()) &&
          lowerThirds_[activeLowerThirdIndex_].title == name &&
          lowerThirds_[activeLowerThirdIndex_].subtitle == msg) {
        activeLowerThirdIndex_ = -1;
        refreshLowerThirdsList();
        emitCurrentPayload();
      }
    }
  });
  connect(clearPrayerBtn, &QPushButton::clicked, this, [this]() {
    for (int i = 0; i < prayerList_->count(); ++i) {
      QListWidgetItem *it = prayerList_->item(i);
      if (activeLowerThirdIndex_ >= 0 &&
          activeLowerThirdIndex_ < static_cast<int>(lowerThirds_.size()) &&
          lowerThirds_[activeLowerThirdIndex_].title == it->data(Qt::UserRole).toString() &&
          lowerThirds_[activeLowerThirdIndex_].subtitle == it->data(Qt::UserRole + 1).toString()) {
        activeLowerThirdIndex_ = -1;
      }
    }
    prayerList_->clear();
    refreshLowerThirdsList();
    emitCurrentPayload();
  });
  if (server_) {
    connect(server_, &ElShaddaiLanServer::prayerRequestReceived, this,
            [this](const QString &name, const QString &msg) {
              auto *item = new QListWidgetItem(msg.isEmpty() ? name : QString("%1 — %2").arg(name, msg));
              item->setData(Qt::UserRole, name);
              item->setData(Qt::UserRole + 1, msg);
              prayerList_->addItem(item);
            });
  }
  ltLayout->addWidget(prayerList_);
  ltLayout->addLayout(prayerBtns);

  ltLayout->addWidget(new QLabel("<b>QR Peticiones en Vivo (Overlay / Proyector):</b>", ltPage));
  auto *pqrRow = new QHBoxLayout();
  prayerQrImg_ = new QLabel(ltPage);
  prayerQrImg_->setFixedSize(84, 84);
  prayerQrImg_->setAlignment(Qt::AlignCenter);
  prayerQrImg_->setStyleSheet("background: white; border-radius: 6px; padding: 3px;");
  auto *pqrCol = new QVBoxLayout();
  prayerQrModeCombo_ = new QComboBox(ltPage);
  prayerQrModeCombo_->addItem("Internet (Cualquier Red / 4G)", "public");
  prayerQrModeCombo_->addItem("Red Local (Solo Wi-Fi Iglesia)", "lan");
  connect(prayerQrModeCombo_, QOverload<int>::of(&QComboBox::currentIndexChanged), this, [this]() {
    updatePrayerQrPreview();
    if (prayerQrActive_) emitCurrentPayload();
  });
  prayerQrToggleBtn_ = new QPushButton("Mostrar QR en Overlay", ltPage);
  connect(prayerQrToggleBtn_, &QPushButton::clicked, this, [this]() {
    prayerQrActive_ = !prayerQrActive_;
    prayerQrToggleBtn_->setText(prayerQrActive_ ? "Ocultar QR del Overlay" : "Mostrar QR en Overlay");
    prayerQrToggleBtn_->setStyleSheet(prayerQrActive_ ? "background-color: #991B1B; color: white; font-weight: bold;" : "");
    emitCurrentPayload();
  });
  pqrCol->addWidget(prayerQrModeCombo_);
  pqrCol->addWidget(prayerQrToggleBtn_);
  pqrRow->addWidget(prayerQrImg_);
  pqrRow->addLayout(pqrCol, 1);
  ltLayout->addLayout(pqrRow);
  ltLayout->addStretch();
  ltScroll->setWidget(ltPage);
  tabs_->addTab(ltScroll, "Títulos / Avisos");

  // Tab 5: Cámara QR y Red (sub-pestañas limpias)
  auto *netHub = new QTabWidget(this);

  // Sub-tab 5.1: Cámara QR
  auto *camPage = new QWidget(netHub);
  auto *camLayout = new QVBoxLayout(camPage);
  auto *ipRow = new QHBoxLayout();
  ipRow->addWidget(new QLabel("Red LAN:", camPage));
  camIpSelect_ = new QComboBox(camPage);
  if (server_) {
    for (const QString &addr : server_->lanIpAddresses()) {
      camIpSelect_->addItem(addr, addr);
    }
  } else {
    camIpSelect_->addItem("127.0.0.1", "127.0.0.1");
  }
  connect(camIpSelect_, QOverload<int>::of(&QComboBox::currentIndexChanged), this,
          &ElShaddaiDock::updateQrCode);
  ipRow->addWidget(camIpSelect_, 1);

  qrImageLabel_ = new QLabel(camPage);
  qrImageLabel_->setAlignment(Qt::AlignCenter);
  qrImageLabel_->setMinimumHeight(178);
  qrImageLabel_->setStyleSheet("background: white; border-radius: 8px; padding: 6px;");

  camUrlLabel_ = new QLabel(camPage);
  camUrlLabel_->setAlignment(Qt::AlignCenter);
  camUrlLabel_->setTextInteractionFlags(Qt::TextSelectableByMouse);
  camUrlLabel_->setStyleSheet("color: #00E5FF; font-weight: bold;");

  auto *copyUrlBtn = new QPushButton("Copiar URL de Cámara QR", camPage);
  connect(copyUrlBtn, &QPushButton::clicked, this, [this]() {
    if (auto *cb = QApplication::clipboard()) {
      cb->setText(camUrlLabel_->text());
    }
  });

  auto *camSceneRow = new QHBoxLayout();
  camSceneRow->addWidget(new QLabel("Escena destino:", camPage));
  camSceneCombo_ = new QComboBox(camPage);
  camSceneCombo_->addItem("(Escena actual)", "");
  camSceneRow->addWidget(camSceneCombo_, 1);

  autoAddCamCheck_ = new QCheckBox("Auto-agregar cámara a la escena al conectar", camPage);
  autoAddCamCheck_->setChecked(true);

  camList_ = new QListWidget(camPage);
  camList_->setMaximumHeight(74);
  auto *addCamBtn = new QPushButton("Agregar Cámara QR Seleccionada a Escena", camPage);
  addCamBtn->setStyleSheet("background-color: #00A3FF; color: white; font-weight: bold; padding: 6px;");
  connect(addCamBtn, &QPushButton::clicked, this,
          &ElShaddaiDock::addSelectedMobileCamToCurrentScene);

  if (server_) {
    connect(server_, &ElShaddaiLanServer::mobileCamsChanged, this,
            &ElShaddaiDock::refreshMobileCamsList);
    connect(server_, &ElShaddaiLanServer::mobileCamConnected, this,
            [this](const QString &camId, const QString &camName) {
              if (autoAddCamCheck_ && autoAddCamCheck_->isChecked()) {
                addMobileCamToCurrentScene(camId, camName);
              }
            });
  }

  camLayout->addLayout(ipRow);
  camLayout->addWidget(qrImageLabel_);
  camLayout->addWidget(camUrlLabel_);
  camLayout->addWidget(copyUrlBtn);
  camLayout->addLayout(camSceneRow);
  camLayout->addWidget(autoAddCamCheck_);
  camLayout->addWidget(new QLabel("<b>Cámaras conectadas:</b>", camPage));
  camLayout->addWidget(camList_);
  camLayout->addWidget(addCamBtn);
  netHub->addTab(camPage, "Cámara QR");

  // Sub-tab 5.2: Overlay, Proyector y Estilo
  auto *netScroll = new QScrollArea(netHub);
  netScroll->setWidgetResizable(true);
  netScroll->setFrameShape(QFrame::NoFrame);
  auto *netPage = new QWidget(netScroll);
  auto *netLayout = new QVBoxLayout(netPage);
  const QString ip = server_ ? server_->lanIpAddress() : "127.0.0.1";
  const quint16 p = server_ ? server_->port() : 4174;
  networkInfoLabel_ = new QLabel(
    QString("<b>Overlay (OBS):</b> http://127.0.0.1:%1/overlay<br>"
            "<b>Proyector LAN:</b> http://%2:%1/projector<br>"
            "<b>Remoto Total:</b> http://%2:%1/remote<br>"
            "<b>Peticiones:</b> http://%2:%1/peticiones")
      .arg(p)
      .arg(ip),
    netPage);
  networkInfoLabel_->setTextInteractionFlags(Qt::TextSelectableByMouse);
  networkInfoLabel_->setWordWrap(true);

  auto *addOverlayBtn = new QPushButton("Agregar Overlay El Shaddai a Escena Actual", netPage);
  addOverlayBtn->setStyleSheet("background-color: #00A3FF; color: white; font-weight: bold; padding: 6px;");
  connect(addOverlayBtn, &QPushButton::clicked, this,
          &ElShaddaiDock::addOverlayBrowserSourceToCurrentScene);

  auto *openProjBtn = new QPushButton("Abrir Proyector Secundario OBS (Pantalla 2)", netPage);
  connect(openProjBtn, &QPushButton::clicked, this, []() {
    obs_frontend_open_projector("Preview", 1, "", "");
  });

  netLayout->addWidget(networkInfoLabel_);
  netLayout->addWidget(addOverlayBtn);
  netLayout->addWidget(openProjBtn);

  netLayout->addWidget(new QLabel("<b>Fondo del Proyector (/projector):</b>", netPage));
  projBgCombo_ = new QComboBox(netPage);
  projBgCombo_->addItem("Midnight (Azul Profundo)", "midnight");
  projBgCombo_->addItem("Dorado Clásico", "gold");
  projBgCombo_->addItem("Azul Real", "royal");
  projBgCombo_->addItem("Negro Puro", "black");
  const int pbgIdx = projBgCombo_->findData(projectorBg_);
  projBgCombo_->setCurrentIndex(pbgIdx >= 0 ? pbgIdx : 0);
  connect(projBgCombo_, QOverload<int>::of(&QComboBox::currentIndexChanged), this, [this]() {
    projectorBg_ = projBgCombo_->currentData().toString();
    saveStyle();
    emitCurrentPayload();
  });
  netLayout->addWidget(projBgCombo_);

  netLayout->addWidget(new QLabel("<b>Estilo Visual del Overlay en Vivo:</b>", netPage));
  stylePosCombo_ = new QComboBox(netPage);
  stylePosCombo_->addItem("Posición: Banda Inferior", "bottom");
  stylePosCombo_->addItem("Posición: Centro", "center");
  stylePosCombo_->addItem("Posición: Superior", "top");
  stylePosCombo_->setCurrentIndex(stylePosCombo_->findData(stylePosition_));

  styleScaleCombo_ = new QComboBox(netPage);
  styleScaleCombo_->addItem("Texto: Pequeño (80%)", 0.8);
  styleScaleCombo_->addItem("Texto: Normal (100%)", 1.0);
  styleScaleCombo_->addItem("Texto: Grande (120%)", 1.2);
  styleScaleCombo_->addItem("Texto: Extra (140%)", 1.4);
  const int scIdx = styleScaleCombo_->findData(styleFontScale_);
  styleScaleCombo_->setCurrentIndex(scIdx >= 0 ? scIdx : 1);

  styleAccentCombo_ = new QComboBox(netPage);
  styleAccentCombo_->addItem("Acento: Cyan (#00E5FF)", "#00E5FF");
  styleAccentCombo_->addItem("Acento: Dorado (#D4AF37)", "#D4AF37");
  styleAccentCombo_->addItem("Acento: Blanco (#FFFFFF)", "#FFFFFF");
  const int acIdx = styleAccentCombo_->findData(styleAccentColor_);
  styleAccentCombo_->setCurrentIndex(acIdx >= 0 ? acIdx : 0);

  styleOpacitySlider_ = new QSlider(Qt::Horizontal, netPage);
  styleOpacitySlider_->setRange(40, 98);
  styleOpacitySlider_->setValue(static_cast<int>(styleBgOpacity_ * 100));

  auto applyStyle = [this]() {
    stylePosition_ = stylePosCombo_->currentData().toString();
    styleFontScale_ = styleScaleCombo_->currentData().toDouble();
    styleAccentColor_ = styleAccentCombo_->currentData().toString();
    styleBgOpacity_ = styleOpacitySlider_->value() / 100.0;
    saveStyle();
    emitCurrentPayload();
  };
  connect(stylePosCombo_, QOverload<int>::of(&QComboBox::currentIndexChanged), this, applyStyle);
  connect(styleScaleCombo_, QOverload<int>::of(&QComboBox::currentIndexChanged), this, applyStyle);
  connect(styleAccentCombo_, QOverload<int>::of(&QComboBox::currentIndexChanged), this, applyStyle);
  connect(styleOpacitySlider_, &QSlider::valueChanged, this, applyStyle);

  netLayout->addWidget(stylePosCombo_);
  netLayout->addWidget(styleScaleCombo_);
  netLayout->addWidget(styleAccentCombo_);
  netLayout->addWidget(new QLabel("Opacidad del fondo:", netPage));
  netLayout->addWidget(styleOpacitySlider_);
  netLayout->addStretch();
  netScroll->setWidget(netPage);
  netHub->addTab(netScroll, "Overlay / Estilo");

  tabs_->addTab(netHub, "QR / Red");

  mainLayout->addWidget(tabs_);
}

void ElShaddaiDock::filterVerses() {
  bibleList_->clear();
  const int selectedBibleId = bibleSelect_->currentData().toInt();
  const QString q = bibleSearch_->text().trimmed().toLower();
  int count = 0;

  for (const auto &v : verses_) {
    if (selectedBibleId > 0 && v.bibleId != selectedBibleId) continue;
    if (!q.isEmpty() && !v.searchKey.contains(q)) continue;

    auto *item = new QListWidgetItem(
      QString("%1 %2:%3 — %4").arg(v.bookName).arg(v.chapter).arg(v.verse).arg(v.text));
    item->setData(Qt::UserRole, v.id);
    bibleList_->addItem(item);
    if (++count >= 60) break;
  }
}

void ElShaddaiDock::filterHymns() {
  hymnList_->clear();
  const QString q = hymnSearch_->text().trimmed().toLower();
  for (int i = 0; i < static_cast<int>(hymns_.size()); ++i) {
    const auto &h = hymns_[i];
    const QString label = h.number > 0 ? QString("#%1 • %2").arg(h.number).arg(h.title) : h.title;
    if (!q.isEmpty() && !label.toLower().contains(q)) continue;
    auto *item = new QListWidgetItem(label);
    item->setData(Qt::UserRole, i);
    hymnList_->addItem(item);
  }
}

void ElShaddaiDock::refreshLowerThirdsList() {
  const int prevRow = ltList_->currentRow();
  ltList_->clear();
  for (int i = 0; i < static_cast<int>(lowerThirds_.size()); ++i) {
    const auto &lt = lowerThirds_[i];
    const QString prefix = (i == activeLowerThirdIndex_) ? "[AL AIRE] " : "";
    auto *item = new QListWidgetItem(prefix + lt.title + " — " + lt.subtitle);
    item->setData(Qt::UserRole, i);
    ltList_->addItem(item);
  }
  if (prevRow >= 0 && prevRow < ltList_->count()) {
    ltList_->setCurrentRow(prevRow);
  } else if (activeLowerThirdIndex_ >= 0 && activeLowerThirdIndex_ < ltList_->count()) {
    ltList_->setCurrentRow(activeLowerThirdIndex_);
  }
}

void ElShaddaiDock::clearScreen() {
  activeVerseId_ = -1;
  activeHymnIndex_ = -1;
  activeSlideIndex_ = -1;
  activeLowerThirdIndex_ = -1;
  customVerseActive_ = false;
  refreshLowerThirdsList();
  emitCurrentPayload();
}

void ElShaddaiDock::emitCurrentPayload() {
  QJsonObject payload;
  payload["kind"] = "logo";
  payload["title"] = "El Shaddai Gran Visión";
  payload["subtitle"] = "Bienvenidos a la Casa del Señor";

  if (customVerseActive_) {
    payload["kind"] = "verse";
    payload["reference"] = customVerseRef_;
    QJsonArray arr;
    arr.append(customVerseText_);
    payload["lines"] = arr;
  } else if (activeVerseId_ > 0) {
    for (const auto &v : verses_) {
      if (v.id == activeVerseId_) {
        payload["kind"] = "verse";
        payload["reference"] = QString("%1 %2:%3").arg(v.bookName).arg(v.chapter).arg(v.verse);
        QJsonArray arr;
        arr.append(v.text);
        payload["lines"] = arr;
        break;
      }
    }
  } else if (activeHymnIndex_ >= 0 && activeHymnIndex_ < static_cast<int>(hymns_.size()) &&
             activeSlideIndex_ >= 0 &&
             activeSlideIndex_ < static_cast<int>(hymns_[activeHymnIndex_].slides.size())) {
    const auto &h = hymns_[activeHymnIndex_];
    const auto &sl = h.slides[activeSlideIndex_];
    payload["kind"] = "hymn";
    payload["reference"] = QString("%1 • %2").arg(h.title, sl.label);
    QJsonArray arr;
    for (const QString &ln : sl.lines) arr.append(ln);
    payload["lines"] = arr;
  }

  if (activeLowerThirdIndex_ >= 0 &&
      activeLowerThirdIndex_ < static_cast<int>(lowerThirds_.size())) {
    QJsonObject ltObj;
    ltObj["title"] = lowerThirds_[activeLowerThirdIndex_].title;
    ltObj["subtitle"] = lowerThirds_[activeLowerThirdIndex_].subtitle;
    ltObj["color"] = ltColor_;
    ltObj["animation"] = ltAnimation_;
    payload["lowerThird"] = ltObj;
  }

  QJsonObject stObj;
  stObj["position"] = stylePosition_;
  stObj["fontScale"] = styleFontScale_;
  stObj["bgOpacity"] = styleBgOpacity_;
  stObj["accentColor"] = styleAccentColor_;
  payload["style"] = stObj;

  QJsonObject tmObj;
  tmObj["active"] = timerActive_;
  tmObj["showOnOverlay"] = timerOverlayCheck_ ? timerOverlayCheck_->isChecked() : true;
  tmObj["label"] = timerLabelInput_ ? timerLabelInput_->text() : QString("Tiempo");
  tmObj["formatted"] = formatSeconds(timerSeconds_);
  tmObj["position"] = timerPosition_;
  tmObj["scale"] = timerScale_;
  tmObj["ended"] = timerEnded_;
  payload["timer"] = tmObj;

  QJsonObject tkObj;
  tkObj["active"] = tickerActive_;
  tkObj["text"] = tickerText_;
  payload["ticker"] = tkObj;
  payload["projectorBg"] = projectorBg_;

  QJsonObject pqrObj;
  pqrObj["active"] = prayerQrActive_;
  pqrObj["url"] = currentPrayerQrUrl();
  payload["prayerQr"] = pqrObj;

  currentPayload_ = payload;
  if (server_) {
    server_->broadcastPayload(payload);
  }
}

void ElShaddaiDock::syncObsScenes() {
  QString prevTarget;
  if (camSceneCombo_) {
    prevTarget = camSceneCombo_->currentData().toString();
    camSceneCombo_->blockSignals(true);
    camSceneCombo_->clear();
    camSceneCombo_->addItem("(Escena actual)", "");
  }

  QJsonArray arr;
  char **names = obs_frontend_get_scene_names();
  if (names) {
    for (char **p = names; *p != nullptr; ++p) {
      const QString sName = QString::fromUtf8(*p);
      arr.append(sName);
      if (camSceneCombo_) {
        camSceneCombo_->addItem(sName, sName);
      }
    }
    bfree(names);
  }

  if (camSceneCombo_) {
    const int idx = camSceneCombo_->findData(prevTarget);
    camSceneCombo_->setCurrentIndex(idx >= 0 ? idx : 0);
    camSceneCombo_->blockSignals(false);
  }
  if (server_) {
    server_->broadcastScenes(arr);
  }
}

static obs_source_t *getActiveOrPreviewScene() {
  if (obs_frontend_preview_program_mode_active()) {
    if (obs_source_t *prev = obs_frontend_get_current_preview_scene()) {
      return prev;
    }
  }
  return obs_frontend_get_current_scene();
}

void ElShaddaiDock::addBrowserSourceToCurrentScene(const QString &sourceName, const QString &url,
                                                   const QString &targetSceneName,
                                                   int width, int height) {
  obs_source_t *targetSceneSrc = targetSceneName.isEmpty()
                                   ? getActiveOrPreviewScene()
                                   : obs_get_source_by_name(targetSceneName.toUtf8().constData());
  if (!targetSceneSrc) return;
  obs_scene_t *scene = obs_scene_from_source(targetSceneSrc);
  if (scene) {
    obs_data_t *settings = obs_data_create();
    obs_data_set_string(settings, "url", url.toUtf8().constData());
    obs_data_set_int(settings, "width", width);
    obs_data_set_int(settings, "height", height);
    obs_data_set_bool(settings, "fps_custom", true);
    obs_data_set_int(settings, "fps", 30);
    obs_data_set_bool(settings, "shutdown", false);
    obs_data_set_bool(settings, "restart_when_active", false);

    obs_source_t *browserSrc =
      obs_source_create("browser_source", sourceName.toUtf8().constData(), settings, nullptr);
    if (browserSrc) {
      obs_scene_add(scene, browserSrc);
      obs_source_release(browserSrc);
    }
    obs_data_release(settings);
  }
  obs_source_release(targetSceneSrc);
}

void ElShaddaiDock::addOverlayBrowserSourceToCurrentScene() {
  const quint16 p = server_ ? server_->port() : 4174;
  addBrowserSourceToCurrentScene("El Shaddai Overlay",
                                 QString("http://127.0.0.1:%1/overlay").arg(p));
}

void ElShaddaiDock::refreshMobileCamsList() {
  if (!camList_ || !server_) return;
  camList_->clear();
  for (const auto &cam : server_->mobileCams()) {
    auto *item = new QListWidgetItem(QString("%1 (%2)").arg(cam.name, cam.camId));
    item->setData(Qt::UserRole, cam.camId);
    item->setData(Qt::UserRole + 1, cam.name);
    camList_->addItem(item);
  }
}

void ElShaddaiDock::addSelectedMobileCamToCurrentScene() {
  if (!camList_ || !camList_->currentItem()) return;
  const QString camId = camList_->currentItem()->data(Qt::UserRole).toString();
  const QString camName = camList_->currentItem()->data(Qt::UserRole + 1).toString();
  addMobileCamToCurrentScene(camId, camName);
}

void ElShaddaiDock::addMobileCamToCurrentScene(const QString &camId, const QString &camName) {
  if (camId.isEmpty()) return;
  const QString srcName = QString("Cámara QR - %1").arg(camName);
  const QString targetScene = camSceneCombo_ ? camSceneCombo_->currentData().toString() : QString();
  const quint16 p = server_ ? server_->port() : 4174;
  const QString url = QString("http://127.0.0.1:%1/cam-viewer?id=%2").arg(p).arg(camId);
  if (obs_source_t *existing = obs_get_source_by_name(srcName.toUtf8().constData())) {
    obs_data_t *settings = obs_source_get_settings(existing);
    obs_data_set_string(settings, "url", url.toUtf8().constData());
    obs_data_set_int(settings, "width", 1920);
    obs_data_set_int(settings, "height", 1080);
    obs_data_set_bool(settings, "fps_custom", true);
    obs_data_set_int(settings, "fps", 30);
    obs_data_set_bool(settings, "shutdown", false);
    obs_data_set_bool(settings, "restart_when_active", false);
    obs_source_update(existing, settings);
    obs_data_release(settings);

    obs_source_t *targetSceneSrc = targetScene.isEmpty()
                                     ? getActiveOrPreviewScene()
                                     : obs_get_source_by_name(targetScene.toUtf8().constData());
    if (targetSceneSrc) {
      if (obs_scene_t *scene = obs_scene_from_source(targetSceneSrc)) {
        if (!obs_scene_find_source(scene, srcName.toUtf8().constData())) {
          obs_scene_add(scene, existing);
        }
      }
      obs_source_release(targetSceneSrc);
    }
    obs_source_release(existing);
    return;
  }
  addBrowserSourceToCurrentScene(srcName, url, targetScene, 1920, 1080);
}

void ElShaddaiDock::updateQrCode() {
  if (!qrImageLabel_ || !camUrlLabel_) return;
  const QString ip = camIpSelect_ && !camIpSelect_->currentText().isEmpty()
                       ? camIpSelect_->currentText()
                       : (server_ ? server_->lanIpAddress() : QString("127.0.0.1"));
  const bool useTls = server_ && server_->isTlsRunning();
  const quint16 p = useTls ? server_->tlsPort() : (server_ ? server_->port() : 4174);
  const QString scheme = useTls ? QString("https") : QString("http");
  const QString url = QString("%1://%2:%3/cam").arg(scheme, ip).arg(p);
  camUrlLabel_->setText(url);
  qrImageLabel_->setPixmap(elshaddai_qr::generateQrPixmap(url, 172));
}

void ElShaddaiDock::loadCustomVerses() {
  const QString dir = QStandardPaths::writableLocation(QStandardPaths::AppConfigLocation);
  QFile f(dir + "/el-shaddai-custom-verses.json");
  if (!f.open(QIODevice::ReadOnly)) return;
  const QJsonDocument doc = QJsonDocument::fromJson(f.readAll());
  if (!doc.isArray()) return;
  for (const QJsonValue &val : doc.array()) {
    const QJsonObject o = val.toObject();
    const int id = o.value("id").toInt();
    const QString text = o.value("text").toString();
    bool found = false;
    for (auto &v : verses_) {
      if (v.id == id) {
        v.text = text;
        v.searchKey = QString("%1 %2:%3 %4").arg(v.bookName).arg(v.chapter).arg(v.verse).arg(v.text).toLower();
        found = true;
        break;
      }
    }
    if (!found && id > 0) {
      BibleVerseItem item;
      item.id = id;
      item.bibleId = o.value("bibleId").toInt(1);
      item.bookName = o.value("bookName").toString();
      item.chapter = o.value("chapter").toInt(1);
      item.verse = o.value("verse").toInt(1);
      item.text = text;
      item.searchKey = QString("%1 %2").arg(item.bookName, item.text).toLower();
      verses_.insert(verses_.begin(), item);
    }
  }
}

void ElShaddaiDock::saveCustomVerses() {
  const QString dir = QStandardPaths::writableLocation(QStandardPaths::AppConfigLocation);
  QDir().mkpath(dir);
  QFile f(dir + "/el-shaddai-custom-verses.json");
  if (!f.open(QIODevice::WriteOnly)) return;
  QJsonArray arr;
  for (const auto &v : verses_) {
    if (v.id >= 900000 || (activeVerseId_ > 0 && v.id == activeVerseId_)) {
      QJsonObject o;
      o["id"] = v.id;
      o["bibleId"] = v.bibleId;
      o["bookName"] = v.bookName;
      o["chapter"] = v.chapter;
      o["verse"] = v.verse;
      o["text"] = v.text;
      arr.append(o);
    }
  }
  f.write(QJsonDocument(arr).toJson(QJsonDocument::Compact));
}


static bool collectSceneSourceNames(obs_scene_t *, obs_sceneitem_t *item, void *param) {
  auto *names = static_cast<QStringList *>(param);
  obs_source_t *src = obs_sceneitem_get_source(item);
  if (src) {
    names->append(QString::fromUtf8(obs_source_get_name(src)));
  }
  return true;
}

void ElShaddaiDock::syncTally() {
  if (!server_) return;
  QStringList programNames;
  QStringList previewNames;
  if (obs_source_t *progSrc = obs_frontend_get_current_scene()) {
    if (obs_scene_t *sc = obs_scene_from_source(progSrc)) {
      obs_scene_enum_items(sc, collectSceneSourceNames, &programNames);
    }
    obs_source_release(progSrc);
  }
  if (obs_frontend_preview_program_mode_active()) {
    if (obs_source_t *prevSrc = obs_frontend_get_current_preview_scene()) {
      if (obs_scene_t *sc = obs_scene_from_source(prevSrc)) {
        obs_scene_enum_items(sc, collectSceneSourceNames, &previewNames);
      }
      obs_source_release(prevSrc);
    }
  }
  server_->broadcastTally(programNames, previewNames);
}

void ElShaddaiDock::projectVerseById(int verseId) {
  customVerseActive_ = false;
  activeHymnIndex_ = -1;
  activeSlideIndex_ = -1;
  activeVerseId_ = verseId;
  emitCurrentPayload();
}

void ElShaddaiDock::projectHymnSlide(int hymnIndex, int slideIndex) {
  customVerseActive_ = false;
  activeVerseId_ = -1;
  activeHymnIndex_ = hymnIndex;
  activeSlideIndex_ = slideIndex;
  emitCurrentPayload();
}

QJsonArray ElShaddaiDock::searchVersesJson(const QString &query, int limit) const {
  QJsonArray arr;
  const QString q = query.trimmed().toLower();
  const int selectedBibleId = bibleSelect_ ? bibleSelect_->currentData().toInt() : 0;
  for (const auto &v : verses_) {
    if (selectedBibleId > 0 && v.bibleId != selectedBibleId) continue;
    if (!q.isEmpty() && !v.searchKey.contains(q)) continue;
    QJsonObject o;
    o["id"] = v.id;
    o["ref"] = QString("%1 %2:%3").arg(v.bookName).arg(v.chapter).arg(v.verse);
    o["text"] = v.text;
    arr.append(o);
    if (arr.size() >= limit) break;
  }
  return arr;
}

QJsonArray ElShaddaiDock::searchHymnsJson(const QString &query, int limit) const {
  QJsonArray arr;
  const QString q = query.trimmed().toLower();
  for (int i = 0; i < static_cast<int>(hymns_.size()); ++i) {
    const auto &h = hymns_[i];
    const QString label = h.number > 0 ? QString("#%1 • %2").arg(h.number).arg(h.title) : h.title;
    if (!q.isEmpty() && !label.toLower().contains(q)) continue;
    QJsonObject o;
    o["hymnIndex"] = i;
    o["title"] = label;
    QJsonArray slides;
    for (const auto &sl : h.slides) {
      QJsonObject so;
      so["label"] = sl.label;
      QJsonArray lns;
      for (const QString &ln : sl.lines) lns.append(ln);
      so["lines"] = lns;
      slides.append(so);
    }
    o["slides"] = slides;
    arr.append(o);
    if (arr.size() >= limit) break;
  }
  return arr;
}

void ElShaddaiDock::refreshRundownList() {
  if (!rundownList_) return;
  rundownList_->clear();
  for (int i = 0; i < static_cast<int>(rundown_.size()); ++i) {
    const QString prefix = (i == activeRundownIndex_) ? "▶ " : QString("%1. ").arg(i + 1);
    auto *item = new QListWidgetItem(prefix + rundown_[i].label);
    item->setData(Qt::UserRole, i);
    rundownList_->addItem(item);
  }
}

void ElShaddaiDock::activateRundownIndex(int idx) {
  if (idx < 0 || idx >= static_cast<int>(rundown_.size())) return;
  activeRundownIndex_ = idx;
  const auto &r = rundown_[idx];
  if (r.kind == "verse") {
    projectVerseById(r.verseId);
  } else if (r.kind == "hymn") {
    projectHymnSlide(r.hymnIndex, r.slideIndex);
  } else if (r.kind == "lt") {
    activeLowerThirdIndex_ = r.ltIndex;
    refreshLowerThirdsList();
    emitCurrentPayload();
  } else if (r.kind == "scene" && !r.sceneName.isEmpty()) {
    if (obs_source_t *src = obs_get_source_by_name(r.sceneName.toUtf8().constData())) {
      obs_frontend_set_current_scene(src);
      obs_source_release(src);
    }
  }
  refreshRundownList();
}

void ElShaddaiDock::rundownNext() {
  if (rundown_.empty()) return;
  int next = activeRundownIndex_ + 1;
  if (next >= static_cast<int>(rundown_.size())) next = 0;
  activateRundownIndex(next);
}

void ElShaddaiDock::rundownPrev() {
  if (rundown_.empty()) return;
  int prev = activeRundownIndex_ - 1;
  if (prev < 0) prev = static_cast<int>(rundown_.size()) - 1;
  activateRundownIndex(prev);
}

void ElShaddaiDock::loadRundown() {
  const QString dir = QStandardPaths::writableLocation(QStandardPaths::AppConfigLocation);
  QFile f(dir + "/el-shaddai-rundown.json");
  if (!f.open(QIODevice::ReadOnly)) return;
  const QJsonDocument doc = QJsonDocument::fromJson(f.readAll());
  if (!doc.isArray()) return;
  rundown_.clear();
  for (const QJsonValue &val : doc.array()) {
    const QJsonObject o = val.toObject();
    RundownItem r;
    r.kind = o.value("kind").toString();
    r.label = o.value("label").toString();
    r.verseId = o.value("verseId").toInt(-1);
    r.hymnIndex = o.value("hymnIndex").toInt(-1);
    r.slideIndex = o.value("slideIndex").toInt(-1);
    r.ltIndex = o.value("ltIndex").toInt(-1);
    r.sceneName = o.value("sceneName").toString();
    rundown_.push_back(r);
  }
}

void ElShaddaiDock::saveRundown() {
  const QString dir = QStandardPaths::writableLocation(QStandardPaths::AppConfigLocation);
  QDir().mkpath(dir);
  QFile f(dir + "/el-shaddai-rundown.json");
  if (!f.open(QIODevice::WriteOnly)) return;
  QJsonArray arr;
  for (const auto &r : rundown_) {
    QJsonObject o;
    o["kind"] = r.kind;
    o["label"] = r.label;
    o["verseId"] = r.verseId;
    o["hymnIndex"] = r.hymnIndex;
    o["slideIndex"] = r.slideIndex;
    o["ltIndex"] = r.ltIndex;
    o["sceneName"] = r.sceneName;
    arr.append(o);
  }
  f.write(QJsonDocument(arr).toJson(QJsonDocument::Compact));
}

void ElShaddaiDock::loadStyle() {
  const QString dir = QStandardPaths::writableLocation(QStandardPaths::AppConfigLocation);
  QFile f(dir + "/el-shaddai-style.json");
  if (!f.open(QIODevice::ReadOnly)) return;
  const QJsonObject o = QJsonDocument::fromJson(f.readAll()).object();
  if (o.contains("position")) stylePosition_ = o.value("position").toString("bottom");
  if (o.contains("fontScale")) styleFontScale_ = o.value("fontScale").toDouble(1.0);
  if (o.contains("bgOpacity")) styleBgOpacity_ = o.value("bgOpacity").toDouble(0.92);
  if (o.contains("accentColor")) styleAccentColor_ = o.value("accentColor").toString("#00E5FF");
  if (o.contains("timerPosition")) timerPosition_ = o.value("timerPosition").toString("top-right");
  if (o.contains("timerScale")) timerScale_ = o.value("timerScale").toDouble(1.0);
  if (o.contains("projectorBg")) projectorBg_ = o.value("projectorBg").toString("midnight");
  if (o.contains("ltColor")) ltColor_ = o.value("ltColor").toString("cyan");
  if (o.contains("ltAnimation")) ltAnimation_ = o.value("ltAnimation").toString("slide-up");
}

void ElShaddaiDock::saveStyle() {
  const QString dir = QStandardPaths::writableLocation(QStandardPaths::AppConfigLocation);
  QDir().mkpath(dir);
  QFile f(dir + "/el-shaddai-style.json");
  if (!f.open(QIODevice::WriteOnly)) return;
  QJsonObject o;
  o["position"] = stylePosition_;
  o["fontScale"] = styleFontScale_;
  o["bgOpacity"] = styleBgOpacity_;
  o["accentColor"] = styleAccentColor_;
  o["timerPosition"] = timerPosition_;
  o["timerScale"] = timerScale_;
  o["projectorBg"] = projectorBg_;
  o["ltColor"] = ltColor_;
  o["ltAnimation"] = ltAnimation_;
  f.write(QJsonDocument(o).toJson(QJsonDocument::Compact));
}

void ElShaddaiDock::loadLowerThirds() {
  const QString dir = QStandardPaths::writableLocation(QStandardPaths::AppConfigLocation);
  QFile f(dir + "/el-shaddai-lower-thirds.json");
  if (!f.open(QIODevice::ReadOnly)) return;
  const QJsonDocument doc = QJsonDocument::fromJson(f.readAll());
  if (!doc.isArray()) return;
  lowerThirds_.clear();
  for (const QJsonValue &val : doc.array()) {
    const QJsonObject o = val.toObject();
    LowerThirdItem item;
    item.title = o.value("title").toString();
    item.subtitle = o.value("subtitle").toString();
    if (!item.title.isEmpty()) lowerThirds_.push_back(item);
  }
}

void ElShaddaiDock::saveLowerThirds() {
  const QString dir = QStandardPaths::writableLocation(QStandardPaths::AppConfigLocation);
  QDir().mkpath(dir);
  QFile f(dir + "/el-shaddai-lower-thirds.json");
  if (!f.open(QIODevice::WriteOnly)) return;
  QJsonArray arr;
  for (const auto &lt : lowerThirds_) {
    QJsonObject o;
    o["title"] = lt.title;
    o["subtitle"] = lt.subtitle;
    arr.append(o);
  }
  f.write(QJsonDocument(arr).toJson(QJsonDocument::Compact));
}

void ElShaddaiDock::nextHymnSlide() {
  if (activeHymnIndex_ < 0 || activeHymnIndex_ >= static_cast<int>(hymns_.size())) return;
  const int total = static_cast<int>(hymns_[activeHymnIndex_].slides.size());
  if (total == 0) return;
  activeSlideIndex_ = (activeSlideIndex_ + 1) % total;
  activeVerseId_ = -1;
  if (slideList_) slideList_->setCurrentRow(activeSlideIndex_);
  emitCurrentPayload();
}

void ElShaddaiDock::prevHymnSlide() {
  if (activeHymnIndex_ < 0 || activeHymnIndex_ >= static_cast<int>(hymns_.size())) return;
  const int total = static_cast<int>(hymns_[activeHymnIndex_].slides.size());
  if (total == 0) return;
  activeSlideIndex_ = (activeSlideIndex_ - 1 + total) % total;
  activeVerseId_ = -1;
  if (slideList_) slideList_->setCurrentRow(activeSlideIndex_);
  emitCurrentPayload();
}

void ElShaddaiDock::loadCustomHymns() {
  const QString dir = QStandardPaths::writableLocation(QStandardPaths::AppConfigLocation);
  QFile f(dir + "/el-shaddai-custom-hymns.json");
  if (!f.open(QIODevice::ReadOnly)) return;
  const QJsonDocument doc = QJsonDocument::fromJson(f.readAll());
  if (!doc.isArray()) return;
  for (const QJsonValue &val : doc.array()) {
    const QJsonObject o = val.toObject();
    HymnItem h;
    h.id = o.value("id").toInt(900000);
    h.number = o.value("number").toInt(0);
    h.title = o.value("title").toString();
    for (const QJsonValue &sv : o.value("slides").toArray()) {
      const QJsonObject so = sv.toObject();
      HymnSlideItem sl;
      sl.label = so.value("label").toString("Estrofa");
      for (const QJsonValue &lv : so.value("lines").toArray()) sl.lines.append(lv.toString());
      h.slides.push_back(std::move(sl));
    }
    if (!h.title.isEmpty() && !h.slides.empty()) {
      hymns_.insert(hymns_.begin(), std::move(h));
    }
  }
}

void ElShaddaiDock::saveCustomHymn(const HymnItem &h) {
  const QString dir = QStandardPaths::writableLocation(QStandardPaths::AppConfigLocation);
  QDir().mkpath(dir);
  QFile rf(dir + "/el-shaddai-custom-hymns.json");
  QJsonArray arr;
  if (rf.open(QIODevice::ReadOnly)) {
    arr = QJsonDocument::fromJson(rf.readAll()).array();
    rf.close();
  }
  QJsonObject o;
  o["id"] = h.id;
  o["number"] = h.number;
  o["title"] = h.title;
  QJsonArray slides;
  for (const auto &sl : h.slides) {
    QJsonObject so;
    so["label"] = sl.label;
    QJsonArray lns;
    for (const QString &ln : sl.lines) lns.append(ln);
    so["lines"] = lns;
    slides.append(so);
  }
  o["slides"] = slides;
  arr.append(o);
  if (rf.open(QIODevice::WriteOnly)) {
    rf.write(QJsonDocument(arr).toJson(QJsonDocument::Compact));
  }
}

void ElShaddaiDock::openNewHymnDialog() {
  QDialog dlg(this);
  dlg.setWindowTitle("Nuevo / Importar Himno o Coro");
  dlg.resize(400, 360);
  auto *lay = new QVBoxLayout(&dlg);
  auto *numEdit = new QSpinBox(&dlg);
  numEdit->setRange(0, 9999);
  numEdit->setPrefix("Número: #");
  auto *titleEdit = new QLineEdit(&dlg);
  titleEdit->setPlaceholderText("Título del himno o coro...");
  auto *lyricsEdit = new QPlainTextEdit(&dlg);
  lyricsEdit->setPlaceholderText("Pega la letra aquí.\nSepara cada estrofa con una línea en blanco.");
  auto *saveBtn = new QPushButton("Guardar Himno", &dlg);
  saveBtn->setStyleSheet("background-color: #00A3FF; color: white; font-weight: bold; padding: 6px;");
  lay->addWidget(numEdit);
  lay->addWidget(titleEdit);
  lay->addWidget(lyricsEdit);
  lay->addWidget(saveBtn);
  QObject::connect(saveBtn, &QPushButton::clicked, &dlg, &QDialog::accept);
  if (dlg.exec() != QDialog::Accepted) return;

  const QString title = titleEdit->text().trimmed();
  const QString raw = lyricsEdit->toPlainText().trimmed();
  if (title.isEmpty() || raw.isEmpty()) return;

  HymnItem h;
  h.id = 900000 + static_cast<int>(hymns_.size());
  h.number = numEdit->value();
  h.title = title;
  const QStringList blocks = raw.split(QRegularExpression("\n\\s*\n"), Qt::SkipEmptyParts);
  int idx = 1;
  for (const QString &b : blocks) {
    HymnSlideItem sl;
    sl.label = QString("Estrofa %1").arg(idx++);
    sl.lines = b.split('\n', Qt::SkipEmptyParts);
    if (!sl.lines.isEmpty()) h.slides.push_back(std::move(sl));
  }
  if (h.slides.empty()) return;
  saveCustomHymn(h);
  hymns_.insert(hymns_.begin(), std::move(h));
  filterHymns();
}

QString ElShaddaiDock::formatSeconds(int secs) const {
  if (secs < 0) secs = 0;
  const int m = secs / 60;
  const int s = secs % 60;
  return QString("%1:%2").arg(m, 2, 10, QChar('0')).arg(s, 2, 10, QChar('0'));
}

void ElShaddaiDock::onTimerTick() {
  if (!timerRunning_) return;
  if (timerCountUp_) {
    ++timerSeconds_;
  } else if (timerSeconds_ > 0) {
    --timerSeconds_;
    if (timerSeconds_ == 0) {
      timerRunning_ = false;
      timerEnded_ = true;
      countdownTimer_->stop();
    }
  }
  if (timerDisplayLbl_) {
    timerDisplayLbl_->setText(formatSeconds(timerSeconds_));
  }
  emitCurrentPayload();
}

QString ElShaddaiDock::currentPrayerQrUrl() const {
  if (prayerQrModeCombo_ && prayerQrModeCombo_->currentData().toString() == "lan") {
    const QString ip = server_ ? server_->lanIpAddress() : QString("127.0.0.1");
    const quint16 p = server_ ? server_->port() : 4174;
    return QString("http://%1:%2/peticiones").arg(ip).arg(p);
  }
  return QString("https://saul-brobot.duckdns.org/peticiones");
}

void ElShaddaiDock::updatePrayerQrPreview() {
  if (!prayerQrImg_) return;
  prayerQrImg_->setPixmap(elshaddai_qr::generateQrPixmap(currentPrayerQrUrl(), 76));
}

void ElShaddaiDock::pollRemotePrayers() {
  if (!netMgr_ || !prayerList_) return;
  const QUrl url(QString("https://saul-brobot.duckdns.org/api/peticiones?since=%1").arg(lastRemotePrayerId_));
  QNetworkRequest req(url);
  QNetworkReply *reply = netMgr_->get(req);
  connect(reply, &QNetworkReply::finished, this, [this, reply]() {
    reply->deleteLater();
    if (reply->error() != QNetworkReply::NoError) return;
    const QJsonObject obj = QJsonDocument::fromJson(reply->readAll()).object();
    const QJsonArray arr = obj.value("items").toArray();
    for (const QJsonValue &v : arr) {
      const QJsonObject it = v.toObject();
      const int id = it.value("id").toInt();
      if (id > lastRemotePrayerId_) lastRemotePrayerId_ = id;
      const QString name = it.value("name").toString().trimmed();
      const QString msg = it.value("message").toString().trimmed();
      if (name.isEmpty()) continue;
      auto *item = new QListWidgetItem(msg.isEmpty() ? name : QString("%1 — %2").arg(name, msg));
      item->setData(Qt::UserRole, name);
      item->setData(Qt::UserRole + 1, msg);
      prayerList_->addItem(item);
    }
  });
}
