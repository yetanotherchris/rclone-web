class RcloneWeb < Formula
  desc "Web frontend for rclone to manage and run jobs from your browser"
  homepage "https://github.com/yetanotherchris/rclone-web"
  version "1.4.3"

  on_macos do
    if Hardware::CPU.arm?
      url "https://github.com/yetanotherchris/rclone-web/releases/download/v1.4.3/rclone-web-darwin-arm64.tar.gz"
      sha256 "cda6d445bcbf54ea1a5f54487c98745f949f8381042330f7fb427b76aed8d53f"
    else
      url "https://github.com/yetanotherchris/rclone-web/releases/download/v1.4.3/rclone-web-darwin-amd64.tar.gz"
      sha256 "5c95b0a684035a10085bfb7d6ad4fc556c3a820f1259048dfdca120fc344dab1"
    end
  end

  on_linux do
    if Hardware::CPU.arm?
      url "https://github.com/yetanotherchris/rclone-web/releases/download/v1.4.3/rclone-web-linux-arm64.tar.gz"
      sha256 "b052ab3da9a9ab47aeaaa71116662c19635b257335a6f9b8b580ee6678a11f80"
    else
      url "https://github.com/yetanotherchris/rclone-web/releases/download/v1.4.3/rclone-web-linux-amd64.tar.gz"
      sha256 "9990af436bea46ca2f694384c6bf5f41d9917315ca5604a3bcf30f2258c761a0"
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