#pragma once

#include <QObject>
#include <QSslConfiguration>
#include <QTcpServer>
#include <QTcpSocket>
#include <QList>
#include <QJsonObject>
#include <QJsonArray>
#include <functional>

struct MobileCamInfo {
  QString camId;
  QString name;
  QTcpSocket *socket = nullptr;
};

class ElShaddaiTlsServer : public QTcpServer {
  Q_OBJECT

public:
  explicit ElShaddaiTlsServer(const QSslConfiguration &cfg, QObject *parent = nullptr)
    : QTcpServer(parent), sslConfig_(cfg) {}

protected:
  void incomingConnection(qintptr socketDescriptor) override;

private:
  QSslConfiguration sslConfig_;
};

class ElShaddaiLanServer : public QObject {
  Q_OBJECT

public:
  explicit ElShaddaiLanServer(QObject *parent = nullptr);
  ~ElShaddaiLanServer() override;

  bool start(quint16 port = 4174);
  void stop();
  bool isRunning() const { return server_ && server_->isListening(); }
  bool isTlsRunning() const { return tlsServer_ && tlsServer_->isListening(); }
  quint16 port() const { return port_; }
  quint16 tlsPort() const { return tlsPort_; }
  QString lanIpAddress() const;
  QStringList lanIpAddresses() const;

  void broadcastPayload(const QJsonObject &payload);
  void broadcastScenes(const QJsonArray &scenes);
  void broadcastTally(const QStringList &programSources, const QStringList &previewSources);
  void setRemoteCommandHandler(std::function<void(QTcpSocket *, const QJsonObject &)> handler);
  void sendToClient(QTcpSocket *sock, const QJsonObject &obj);
  QList<MobileCamInfo> mobileCams() const { return mobileCams_; }

signals:
  void mobileCamsChanged();
  void mobileCamConnected(const QString &camId, const QString &name);
  void prayerRequestReceived(const QString &name, const QString &message);

private slots:
  void onNewConnection();
  void onSocketReadyRead();
  void onSocketDisconnected();

private:
  void handleHttpRequest(QTcpSocket *sock, const QByteArray &req);
  void handleWebSocketFrames(QTcpSocket *sock);
  void sendWebSocketText(QTcpSocket *sock, const QString &text);
  void broadcastWs(const QJsonObject &obj);

  QTcpServer *server_ = nullptr;
  ElShaddaiTlsServer *tlsServer_ = nullptr;
  quint16 port_ = 4174;
  quint16 tlsPort_ = 4175;
  QList<QTcpSocket *> wsClients_;
  QList<MobileCamInfo> mobileCams_;
  QHash<QTcpSocket *, QByteArray> rxBuffers_;
  QJsonObject latestPayload_;
  QJsonArray latestScenes_;
  std::function<void(QTcpSocket *, const QJsonObject &)> commandHandler_;
};
