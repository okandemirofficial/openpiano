.PHONY: setup app run dev omr clean

setup:          ## OMR Python ortamını ve modelleri kur
	./omr/setup.sh

app:            ## build/PianoTutor.app üret
	./scripts/build-app.sh

run: app        ## .app'i derle ve aç
	open build/PianoTutor.app

dev:            ## Paketlemeden çalıştır (web dosyaları kaynaktan okunur)
	swift run --package-path app

omr:            ## Örnek: make omr IMG=foo.jpg OUT=out/
	omr/.venv/bin/python omr/omr_convert.py "$(IMG)" --out-dir "$(or $(OUT),out)"

clean:
	rm -rf build app/.build
