#pragma once

#include <QWidget>
#include <QCheckBox>
#include <QComboBox>
#include <QLineEdit>
#include <QListWidget>
#include <QPlainTextEdit>
#include <QPushButton>
#include <QLabel>
#include <QSlider>
#include <QSpinBox>
#include <QTabWidget>
#include <QTimer>
#include <QNetworkAccessManager>
#include <QJsonArray>
#include <QJsonObject>
#include <vector>

class ElShaddaiLanServer;

struct BibleVersionItem {
  int id = 0;
  QString code;
  QString name;
};

struct BibleVerseItem {
  int id = 0;
  int bibleId = 0;
  QString bookName;
  int chapter = 0;
  int verse = 0;
  QString text;
  QString searchKey;
};

struct HymnSlideItem {
  QString label;
  QStringList lines;
};

struct HymnItem {
  int id = 0;
  int number = 0;
  QString title;
  QString category;
  std::vector<HymnSlideItem> slides;
};

struct LowerThirdItem {
  QString title;
  QString subtitle;
  bool active = false;
};

struct RundownItem {
  QString kind; // "verse", "hymn", "lt", "scene"
  QString label;
  int verseId = -1;
  int hymnIndex = -1;
  int slideIndex = -1;
  int ltIndex = -1;
  QString sceneName;
};

class ElShaddaiDock : public QWidget {
  Q_OBJECT

public:
  explicit ElShaddaiDock(ElShaddaiLanServer *server, QWidget *parent = nullptr);

  void clearScreen();
  void syncObsScenes();
  void syncTally();
  void projectVerseById(int verseId);
  void projectHymnSlide(int hymnIndex, int slideIndex);
  void nextHymnSlide();
  void prevHymnSlide();
  void rundownNext();
  void rundownPrev();
  QJsonArray searchVersesJson(const QString &query, int limit = 25) const;
  QJsonArray searchHymnsJson(const QString &query, int limit = 15) const;

private:
  void loadDataset();
  void loadCustomVerses();
  void saveCustomVerses();
  void loadCustomHymns();
  void saveCustomHymn(const HymnItem &h);
  void openNewHymnDialog();
  void loadLowerThirds();
  void saveLowerThirds();
  void loadRundown();
  void saveRundown();
  void refreshRundownList();
  void activateRundownIndex(int idx);
  void loadStyle();
  void saveStyle();
  void onTimerTick();
  void pollRemotePrayers();
  void updatePrayerQrPreview();
  QString currentPrayerQrUrl() const;
  QString formatSeconds(int secs) const;
  void setupUi();
  void filterVerses();
  void filterHymns();
  void refreshLowerThirdsList();
  void emitCurrentPayload();
  void addBrowserSourceToCurrentScene(const QString &sourceName, const QString &url,
                                      const QString &targetSceneName = QString(),
                                      int width = 1920, int height = 1080);
  void addOverlayBrowserSourceToCurrentScene();
  void addSelectedMobileCamToCurrentScene();
  void addMobileCamToCurrentScene(const QString &camId, const QString &camName);
  void refreshMobileCamsList();
  void updateQrCode();

  ElShaddaiLanServer *server_ = nullptr;
  std::vector<BibleVersionItem> bibles_;
  std::vector<BibleVerseItem> verses_;
  std::vector<HymnItem> hymns_;
  std::vector<LowerThirdItem> lowerThirds_;
  std::vector<RundownItem> rundown_;
  int activeRundownIndex_ = -1;

  QTimer *countdownTimer_ = nullptr;
  bool timerActive_ = false;
  bool timerRunning_ = false;
  bool timerCountUp_ = false;
  bool timerEnded_ = false;
  int timerSeconds_ = 300;
  int timerInitialSeconds_ = 300;
  QString timerPosition_ = "top-right";
  double timerScale_ = 1.0;

  bool tickerActive_ = false;
  QString tickerText_;
  QString projectorBg_ = "midnight";
  QString ltColor_ = "cyan";
  QString ltAnimation_ = "slide-up";
  bool prayerQrActive_ = false;
  int lastRemotePrayerId_ = 0;
  QNetworkAccessManager *netMgr_ = nullptr;
  QTimer *prayerPollTimer_ = nullptr;

  QString stylePosition_ = "bottom";
  double styleFontScale_ = 1.0;
  double styleBgOpacity_ = 0.92;
  QString styleAccentColor_ = "#00E5FF";

  int activeVerseId_ = -1;
  int activeHymnIndex_ = -1;
  int activeSlideIndex_ = -1;
  int activeLowerThirdIndex_ = -1;
  bool customVerseActive_ = false;
  QString customVerseRef_;
  QString customVerseText_;
  QJsonObject currentPayload_;

  QTabWidget *tabs_ = nullptr;
  QComboBox *bibleSelect_ = nullptr;
  QLineEdit *bibleSearch_ = nullptr;
  QListWidget *bibleList_ = nullptr;
  QLineEdit *bibleRefEdit_ = nullptr;
  QPlainTextEdit *bibleTextEdit_ = nullptr;

  QLineEdit *hymnSearch_ = nullptr;
  QListWidget *hymnList_ = nullptr;
  QListWidget *slideList_ = nullptr;

  QListWidget *ltList_ = nullptr;
  QLineEdit *ltTitleInput_ = nullptr;
  QComboBox *camIpSelect_ = nullptr;
  QLabel *qrImageLabel_ = nullptr;
  QLabel *camUrlLabel_ = nullptr;
  QCheckBox *autoAddCamCheck_ = nullptr;
  QComboBox *camSceneCombo_ = nullptr;
  QListWidget *camList_ = nullptr;

  QListWidget *rundownList_ = nullptr;
  QLineEdit *timerLabelInput_ = nullptr;
  QSpinBox *timerMinutesSpin_ = nullptr;
  QComboBox *timerModeCombo_ = nullptr;
  QCheckBox *timerOverlayCheck_ = nullptr;
  QComboBox *timerSizeCombo_ = nullptr;
  QLabel *timerDisplayLbl_ = nullptr;
  QList<QPushButton *> timerPosButtons_;
  QLineEdit *tickerInput_ = nullptr;
  QPushButton *tickerToggleBtn_ = nullptr;
  QListWidget *prayerList_ = nullptr;
  QComboBox *prayerQrModeCombo_ = nullptr;
  QPushButton *prayerQrToggleBtn_ = nullptr;
  QLabel *prayerQrImg_ = nullptr;
  QComboBox *projBgCombo_ = nullptr;
  QComboBox *stylePosCombo_ = nullptr;
  QComboBox *styleScaleCombo_ = nullptr;
  QSlider *styleOpacitySlider_ = nullptr;
  QComboBox *styleAccentCombo_ = nullptr;
  QLineEdit *ltSubInput_ = nullptr;
  QComboBox *ltColorCombo_ = nullptr;
  QComboBox *ltAnimCombo_ = nullptr;

  QLabel *networkInfoLabel_ = nullptr;
};
