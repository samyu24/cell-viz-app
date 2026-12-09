import os
from selenium import webdriver
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.chrome.service import Service


def create_chrome_driver() -> webdriver.Chrome:
    opts = Options()
    headless = os.environ.get("HEADLESS", "1").lower() not in ("0", "false", "no")
    if headless:
        opts.add_argument("--headless=new")
    opts.add_argument("--no-sandbox")
    opts.add_argument("--disable-dev-shm-usage")
    opts.add_argument("--disable-gpu")
    opts.add_argument("--disable-background-networking")
    opts.add_argument("--window-size=1440,900")
    opts.set_capability("goog:loggingPrefs", {"browser": "SEVERE"})

    chrome_bin = os.environ.get("CHROME_BIN", "").strip()
    if chrome_bin and os.path.isfile(chrome_bin):
        opts.binary_location = chrome_bin

    driver_path = os.environ.get("CHROMEDRIVER_PATH", "").strip()
    if driver_path and os.path.isfile(driver_path):
        service = Service(executable_path=driver_path)
        driver = webdriver.Chrome(service=service, options=opts)
    else:
        driver = webdriver.Chrome(options=opts)

    driver.set_page_load_timeout(30)
    driver.implicitly_wait(2)
    return driver
