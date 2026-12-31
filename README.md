# Code Base Simulator

Payment domain'de `executeRefund()` operasyonunu adım adım gösteren, bağımlılıksız ve interaktif bir frontend uygulamasıdır.

Diyagram ve aktif adımın detayı yan yana durur. `Sonraki` / `Önceki` düğmeleriyle veya ← → tuşlarıyla ilerlenir; diyagramda seçili senaryonun bir kutusuna tıklamak doğrudan o adıma götürür.

## Çalıştırma

```bash
npm run dev
```

Ardından `http://localhost:4173` adresini açın.

Sunucu varsayılan olarak yalnızca bu bilgisayardan erişilebilir (`127.0.0.1`) ve sadece `index.html` ile `src/` altındaki dosyaları sunar. Port `PORT`, dinlenen adres `HOST` ortam değişkeniyle değiştirilebilir; örneğin yerel ağa açmak için `HOST=0.0.0.0 npm run dev`.

## Doğrulama

```bash
npm run check
```

## Mimari

- `src/domain`: Refund node'ları, senaryolar ve edge tanımları.
- `src/application`: Görsel katmandan bağımsız deterministik simülasyon motoru.
- `src/presentation`: SVG graph renderer ve DOM adaptörü.
- `src/styles`: Responsive ve light/dark temalı görünüm.
- `tests`: Domain state transition testleri.

Uygulama haricî frontend paketine ihtiyaç duymaz. Diyagram SVG olarak üretildiği için node ve edge durumları simülasyon snapshot'ından deterministik biçimde hesaplanır.
