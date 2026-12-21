class RcloneWeb < Formula
  desc "Web frontend for rclone to manage and run jobs from your browser"
  homepage "https://github.com/yetanotherchris/rclone-web"
  version "1.4.2"

  on_macos do
    if Hardware::CPU.arm?
      url "https://github.com/yetanotherchris/rclone-web/releases/download/v1.4.2/rclone-web-darwin-arm64.tar.gz"
      sha256 "bb4114924bd8ef46ad4f1bfe9e92ce57ae059fca9f4d28d04af1716b6ca80166"
    else
      url "https://github.com/yetanotherchris/rclone-web/releases/download/v1.4.2/rclone-web-darwin-amd64.tar.gz"
      sha256 "7317398303c1137d0b131f83fc229b10006123c61d00b81a72f623adbcf511d5"
    end
  end

  on_linux do
    if Hardware::CPU.arm?
      url "https://github.com/yetanotherchris/rclone-web/releases/download/v1.4.2/rclone-web-linux-arm64.tar.gz"
      sha256 "750f311117186cf340b77999ec7c54821d779e6dc0f214e06236bf39d08697ab"
    else
      url "https://github.com/yetanotherchris/rclone-web/releases/download/v1.4.2/rclone-web-linux-amd64.tar.gz"
      sha256 "46a46515bb8fd578b8614156a43132ac8e3f7dc87c6d7b9a62faa47ca86f3f50"
    end
  end

  def install
    bin.install "rclone-web-darwin-arm64" => "rclone-web" if OS.mac? && Hardware::CPU.arm?
    bin.install "rclone-web-darwin-amd64" => "rclone-web" if OS.mac? && !Hardware::CPU.arm?
    bin.install "rclone-web-linux-arm64" => "rclone-web" if OS.linux? && Hardware::CPU.arm?
    bin.install "rclone-web-linux-amd64" => "rclone-web" if OS.linux? && !Hardware::CPU.arm?
  end

  test do
    assert_match "rclone-web #{version}", shell_output("#{bin}/rclone-web --version")
  end
end