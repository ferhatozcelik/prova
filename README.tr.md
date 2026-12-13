# Prova

**Gerçek uçuştan önce Betaflight uçuşunun provasını yap.**

Prova, tarayıcıda çalışan bir drone simülatörü. Betaflight uçuş kartına bağlanır, gerçek ayarlarını okur ve kendi kumandanla uçar. Kurulum gerektirmez.

**[Prova'yı aç](https://ferhatozcelik.github.io/prova/)** · [English](README.md)

## Neler yapar

- **Karta canlı bağlantı.** Bluetooth ya da USB ile bağlanır, ayarları okur, alıcıdaki kumandayı canlı alır. Bağlıyken gerçek motorlar kilitli kalır.
- **Her kumanda.** Karttaki alıcıya bağlı kumandalar, USB ile takılan kumandalar, oyun kolları ve klavye.
- **Ayarları güvenle dene.** Betaflight CLI komutlarını önce simülasyonda uygula; beğenirsen CLI komutlarını kopyala ya da "Karta yaz" ile onaylayıp yaz. Onay vermeden karta hiçbir şey yazılmaz.
- **Kayıt.** Olaylar, uçuşlar ve karttan gelen veriler listelenir, CSV olarak indirilir. Kayıtlar yalnız senin tarayıcında kalır.
- **Simülasyona özel.** Otomatik kalkış ve iniş, rüzgar, gün batımı. Otomatik uçuş yalnız simülasyonda vardır.

## Güvenlik

> [!WARNING]
> **Bataryayı takmadan önce pervaneleri sök.**
> Gerçek uçuştan önce kartın USB'sini ve bataryasını çıkarıp yeniden tak, yoksa motor kilidi açılmaz.

## Gereksinim

- Karta bağlanmak için bilgisayarda **Chrome** ya da **Edge** (Web Bluetooth ve Web Serial). Safari ve iPhone desteklenmez.
- **Betaflight 4.5.5** ve **SpeedyBee F405 AIO** ile geliştirildi ve denendi.
- Kart olmadan da oyun kolu ya da klavyeyle uçabilirsin.

## Klavye

| Tuş | İş |
|---|---|
| <kbd>Boşluk</kbd> | Motorları aç, kapat |
| <kbd>T</kbd> | Otomatik kalkış, iniş |
| <kbd>W</kbd> <kbd>S</kbd> | Gaz |
| <kbd>A</kbd> <kbd>D</kbd> | Dönüş |
| <kbd>↑</kbd> <kbd>↓</kbd> <kbd>←</kbd> <kbd>→</kbd> | Yön |
| <kbd>H</kbd> | Gazı askıda durma noktasına getir |

## Ne kadar gerçekçi

| | |
|---|---|
| **Tasarımdan gelen** | Gövde biçimi, 573 g ağırlık, ağırlık dağılımı, motor konumları |
| **Betaflight 4.5'ten uyarlanan** | Açı modu, PID, filtreler, gaz eğrisi, motor karıştırıcı, yatarken gaz telafisi |
| **Tahmini** | Motor itkisi, hava direnci, pervane akışı |
| **Bulunmayan** | Titreşim, kol esnemesi, batarya zayıflaması, dinamik çentik ve RPM filtreleri, anti-gravity |

Simülasyonda iyi uçan bir ayarın gerçekte de iyi uçacağının garantisi yoktur.

## Yerelde çalıştırma

```sh
git clone https://github.com/ferhatozcelik/prova.git
cd prova
python3 -m http.server
```

Sonra http://localhost:8000 adresini aç. Web Bluetooth ve Web Serial yalnız `localhost` ya da HTTPS üzerinde çalışır.

## Dosyalar

| Dosya | İş |
|---|---|
| `js/sim.js` | Fizik ve uçuş kontrolü |
| `js/baglanti.js` | Bluetooth, USB, MSP ve CLI |
| `js/kumanda.js` | USB kumanda ve klavye |
| `js/sahne.js` | 3B sahne |
| `js/kayit.js` | Kayıtlar |
| `tools/model_uret.py` | Fusion çıktısı ve STL'lerden `model/drone.glb` üretir (Blender) |

## Lisans

[GPL-3.0](LICENSE). Uçuş kontrol hesapları ve protokol bilgileri [Betaflight](https://github.com/betaflight/betaflight) projesinden uyarlanmıştır (GPL-3.0). Prova, Betaflight ile bağlantılı ya da onun tarafından onaylanmış değildir.

Üçüncü taraf: [three.js](https://threejs.org) (MIT), [Barlow](https://github.com/jpt/barlow) yazı tipi (SIL OFL 1.1).
