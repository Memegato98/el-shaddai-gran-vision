#include <obs-module.h>
#include <obs-frontend-api.h>
#include <QDockWidget>
#include <QMainWindow>
#include <QMetaObject>

#include "el-shaddai-dock.hpp"
#include "el-shaddai-lan-server.hpp"

OBS_DECLARE_MODULE()
OBS_MODULE_USE_DEFAULT_LOCALE("el-shaddai-studio", "es-ES")

static ElShaddaiLanServer *g_server = nullptr;
static ElShaddaiDock *g_dock = nullptr;
static obs_hotkey_id g_hkClear = OBS_INVALID_HOTKEY_ID;
static obs_hotkey_id g_hkOrdNext = OBS_INVALID_HOTKEY_ID;
static obs_hotkey_id g_hkOrdPrev = OBS_INVALID_HOTKEY_ID;
static obs_hotkey_id g_hkSlideNext = OBS_INVALID_HOTKEY_ID;
static obs_hotkey_id g_hkSlidePrev = OBS_INVALID_HOTKEY_ID;

static void on_hotkey_clear(void *, obs_hotkey_id, obs_hotkey_t *, bool pressed) {
  if (pressed && g_dock) QMetaObject::invokeMethod(g_dock, &ElShaddaiDock::clearScreen, Qt::QueuedConnection);
}
static void on_hotkey_ord_next(void *, obs_hotkey_id, obs_hotkey_t *, bool pressed) {
  if (pressed && g_dock) QMetaObject::invokeMethod(g_dock, &ElShaddaiDock::rundownNext, Qt::QueuedConnection);
}
static void on_hotkey_ord_prev(void *, obs_hotkey_id, obs_hotkey_t *, bool pressed) {
  if (pressed && g_dock) QMetaObject::invokeMethod(g_dock, &ElShaddaiDock::rundownPrev, Qt::QueuedConnection);
}
static void on_hotkey_slide_next(void *, obs_hotkey_id, obs_hotkey_t *, bool pressed) {
  if (pressed && g_dock) QMetaObject::invokeMethod(g_dock, &ElShaddaiDock::nextHymnSlide, Qt::QueuedConnection);
}
static void on_hotkey_slide_prev(void *, obs_hotkey_id, obs_hotkey_t *, bool pressed) {
  if (pressed && g_dock) QMetaObject::invokeMethod(g_dock, &ElShaddaiDock::prevHymnSlide, Qt::QueuedConnection);
}

static void on_frontend_event(enum obs_frontend_event event, void *) {
  if (event == OBS_FRONTEND_EVENT_FINISHED_LOADING) {
    if (g_dock) {
      QMetaObject::invokeMethod(
        g_dock,
        []() {
          g_dock->syncObsScenes();
          g_dock->syncTally();
          if (auto *dockWidget = qobject_cast<QDockWidget *>(g_dock->parentWidget())) {
            dockWidget->setFloating(false);
            if (auto *mainWin = static_cast<QMainWindow *>(obs_frontend_get_main_window())) {
              mainWin->addDockWidget(Qt::RightDockWidgetArea, dockWidget);
            }
            dockWidget->setVisible(true);
            dockWidget->show();
            dockWidget->raise();
          }
        },
        Qt::QueuedConnection);
    }
  } else if (event == OBS_FRONTEND_EVENT_SCENE_LIST_CHANGED ||
             event == OBS_FRONTEND_EVENT_SCENE_CHANGED ||
             event == OBS_FRONTEND_EVENT_PREVIEW_SCENE_CHANGED ||
             event == OBS_FRONTEND_EVENT_STUDIO_MODE_ENABLED ||
             event == OBS_FRONTEND_EVENT_STUDIO_MODE_DISABLED) {
    if (g_dock) {
      QMetaObject::invokeMethod(
        g_dock,
        []() {
          g_dock->syncObsScenes();
          g_dock->syncTally();
        },
        Qt::QueuedConnection);
    }
  }
}

bool obs_module_load(void) {
  auto *mainWin = static_cast<QMainWindow *>(obs_frontend_get_main_window());
  g_server = new ElShaddaiLanServer(mainWin);
  g_server->start(4174);

  g_dock = new ElShaddaiDock(g_server, mainWin);
  obs_frontend_add_dock_by_id("el_shaddai_dock", "El Shaddai — Culto en Vivo", g_dock);

  g_server->setRemoteCommandHandler([](QTcpSocket *client, const QJsonObject &cmd) {
    if (!g_dock) return;
    QMetaObject::invokeMethod(
      g_dock,
      [client, cmd]() {
        const QString action = cmd.value("action").toString();
        if (action == "clear-screen") {
          g_dock->clearScreen();
        } else if (action == "transition") {
          obs_frontend_preview_program_trigger_transition();
        } else if (action == "toggle-stream") {
          if (obs_frontend_streaming_active()) obs_frontend_streaming_stop();
          else obs_frontend_streaming_start();
        } else if (action == "toggle-record") {
          if (obs_frontend_recording_active()) obs_frontend_recording_stop();
          else obs_frontend_recording_start();
        } else if (action == "set-scene") {
          const QString name = cmd.value("sceneName").toString();
          obs_source_t *src = obs_get_source_by_name(name.toUtf8().constData());
          if (src) {
            obs_frontend_set_current_scene(src);
            obs_source_release(src);
          }
        } else if (action == "rundown-next") {
          g_dock->rundownNext();
        } else if (action == "rundown-prev") {
          g_dock->rundownPrev();
        } else if (action == "project-verse") {
          g_dock->projectVerseById(cmd.value("id").toInt());
        } else if (action == "project-hymn") {
          g_dock->projectHymnSlide(cmd.value("hymnIndex").toInt(), cmd.value("slideIndex").toInt());
        } else if (action == "search-verses" && g_server) {
          QJsonObject resp;
          resp["type"] = "search-results";
          resp["kind"] = "verses";
          resp["items"] = g_dock->searchVersesJson(cmd.value("query").toString(), 25);
          g_server->sendToClient(client, resp);
        } else if (action == "search-hymns" && g_server) {
          QJsonObject resp;
          resp["type"] = "search-results";
          resp["kind"] = "hymns";
          resp["items"] = g_dock->searchHymnsJson(cmd.value("query").toString(), 15);
          g_server->sendToClient(client, resp);
        }
      },
      Qt::QueuedConnection);
  });

  QObject::connect(g_server, &ElShaddaiLanServer::mobileCamsChanged, g_dock,
                   []() { if (g_dock) g_dock->syncTally(); });

  obs_frontend_add_event_callback(on_frontend_event, nullptr);
  g_hkClear = obs_hotkey_register_frontend("el_shaddai.clear_screen", "El Shaddai: Quitar de Pantalla", on_hotkey_clear, nullptr);
  g_hkOrdNext = obs_hotkey_register_frontend("el_shaddai.rundown_next", "El Shaddai: Orden - Siguiente", on_hotkey_ord_next, nullptr);
  g_hkOrdPrev = obs_hotkey_register_frontend("el_shaddai.rundown_prev", "El Shaddai: Orden - Anterior", on_hotkey_ord_prev, nullptr);
  g_hkSlideNext = obs_hotkey_register_frontend("el_shaddai.slide_next", "El Shaddai: Himno - Estrofa Siguiente", on_hotkey_slide_next, nullptr);
  g_hkSlidePrev = obs_hotkey_register_frontend("el_shaddai.slide_prev", "El Shaddai: Himno - Estrofa Anterior", on_hotkey_slide_prev, nullptr);
  blog(LOG_INFO, "[el-shaddai-studio] Plugin cargado (LAN Server en puerto 4174)");
  return true;
}

void obs_module_unload(void) {
  if (g_hkClear != OBS_INVALID_HOTKEY_ID) obs_hotkey_unregister(g_hkClear);
  if (g_hkOrdNext != OBS_INVALID_HOTKEY_ID) obs_hotkey_unregister(g_hkOrdNext);
  if (g_hkOrdPrev != OBS_INVALID_HOTKEY_ID) obs_hotkey_unregister(g_hkOrdPrev);
  if (g_hkSlideNext != OBS_INVALID_HOTKEY_ID) obs_hotkey_unregister(g_hkSlideNext);
  if (g_hkSlidePrev != OBS_INVALID_HOTKEY_ID) obs_hotkey_unregister(g_hkSlidePrev);
  obs_frontend_remove_event_callback(on_frontend_event, nullptr);
  if (g_server) {
    g_server->stop();
  }
}
