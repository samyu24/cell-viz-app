import os
import platform
from appium import webdriver
from appium.options.common import AppiumOptions


MOBILE_UA = (
    "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/125.0.0.0 Mobile Safari/537.36"
)


def _build_appium_options(
    include_binary: bool = True,
    include_driver_path: bool = False,
    include_autodownload: bool = True,
    include_mobile_emulation: bool = True,
) -> AppiumOptions:
    opts = AppiumOptions()
    sys_name = platform.system()
    default_plat = "Windows" if sys_name == "Windows" else ("macOS" if sys_name == "Darwin" else "linux")
    opts.set_capability("platformName", os.environ.get("APPIUM_PLATFORM", default_plat).lower())
    opts.set_capability("appium:automationName", "Chromium")
    opts.set_capability("browserName", "chrome")
    if include_autodownload:
        opts.set_capability("appium:autodownloadEnabled", True)
    if include_driver_path and os.environ.get("CHROMEDRIVER_PATH"):
        opts.set_capability("appium:chromedriverExecutable", os.environ["CHROMEDRIVER_PATH"])

    chrome_opts = {
        "args": [
            "--headless=new",
            "--no-sandbox",
            "--disable-dev-shm-usage",
            "--disable-gpu",
            "--disable-background-networking",
            "--window-size=390,844",
            "--force-device-scale-factor=3",
            f"--user-agent={MOBILE_UA}",
        ],
    }
    if include_mobile_emulation:
        chrome_opts["mobileEmulation"] = {
            "deviceMetrics": {"width": 390, "height": 844, "pixelRatio": 3.0},
            "userAgent": MOBILE_UA,
        }
    if include_binary and os.environ.get("CHROME_BIN"):
        chrome_opts["binary"] = os.environ["CHROME_BIN"]

    opts.set_capability("goog:chromeOptions", chrome_opts)
    return opts


def create_appium_driver(appium_url: str) -> webdriver.Remote:
    attempts = [
        (True, False, True, True),
        (True, True, False, True),
        (False, False, True, True),
        (False, False, False, False),
    ]
    last_err = None
    for inc_bin, inc_drv, inc_auto, inc_mob in attempts:
        try:
            opts = _build_appium_options(inc_bin, inc_drv, inc_auto, inc_mob)
            driver = webdriver.Remote(appium_url, options=opts)
            driver.implicitly_wait(2)
            return driver
        except Exception as exc:
            last_err = exc
            print(
                f"[Appium] Driver init attempt (bin={inc_bin}, drv={inc_drv}, auto={inc_auto}, mob={inc_mob}) failed: {exc}"
            )
    raise last_err
