class RcloneWeb < Formula
  desc "Web frontend for rclone to manage and run jobs from your browser"
  homepage "https://github.com/yetanotherchris/rclone-web"
  version "1.4.1"

  on_macos do
    if Hardware::CPU.arm?
      url "https://github.com/yetanotherchris/rclone-web/releases/download/v1.4.1/rclone-web-darwin-arm64.tar.gz"
      sha256 "c471e48246f73258cd7f08f6c6b9344ba1b6fcb6962cb0e41e761bfca0cd20e9"
    else
      url "https://github.com/yetanotherchris/rclone-web/releases/download/v1.4.1/rclone-web-darwin-amd64.tar.gz"
      sha256 "5cbc41887f3e7febaaeeac5f0b4034ccb37e2986e408462b69d703644b4ccdbf"
    end
  end

  on_linux do
    if Hardware::CPU.arm?
      url "https://github.com/yetanotherchris/rclone-web/releases/download/v1.4.1/rclone-web-linux-arm64.tar.gz"
      sha256 "0ae8d2c9bf7601781d4229bcd45afe2f9a8949314d471b0ce300aeb0d073f49d"
    else
      url "https://github.com/yetanotherchris/rclone-web/releases/download/v1.4.1/rclone-web-linux-amd64.tar.gz"
      sha256 "e8baba8f2aee1d4bc5c840c5a4c6acbca85d4acdcbc2614ae1a632d7f44270e4"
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