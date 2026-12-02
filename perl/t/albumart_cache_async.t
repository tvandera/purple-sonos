use strict;
use warnings;

use Digest::SHA qw(sha256_hex);
use Test::More;

use Sonos::AlbumArtCache;

{
    package TestAlbumArtSystem;

    sub new {
        return bless { logs => [] }, shift;
    }

    sub players {
        return bless( {}, 'TestAlbumArtPlayer' );
    }

    sub log {
        my ( $self, @message ) = @_;
        push @{ $self->{logs} }, \@message;
    }
}

{
    package TestAlbumArtPlayer;

    sub location {
        return 'http://sonos.local:1400/';
    }
}

{
    package TestAlbumArtFuture;

    sub new {
        return bless {}, shift;
    }

    sub on_done {
        $_[0]->{on_done} = $_[1];
        return $_[0];
    }

    sub on_fail {
        $_[0]->{on_fail} = $_[1];
        return $_[0];
    }

    sub fail {
        my ( $self, $error ) = @_;
        $self->{on_fail}->($error);
    }

    sub succeed {
        my ( $self, $response ) = @_;
        $self->{on_done}->($response);
    }
}

{
    package TestAlbumArtHTTPClient;

    sub new {
        return bless { requests => 0 }, shift;
    }

    sub do_request {
        my ($self) = @_;
        $self->{requests}++;
        return $self->{future} = TestAlbumArtFuture->new();
    }
}

{
    package TestAlbumArtResponse;

    sub is_success {
        return 1;
    }

    sub content {
        return 'original image';
    }
}

my $system = TestAlbumArtSystem->new();
my $client = TestAlbumArtHTTPClient->new();
my $cache  = bless {
    _system     => $system,
    _album_art  => {},
    _httpclient => $client,
    _inflight   => {},
}, 'Sonos::AlbumArtCache';

local *Sonos::AlbumArtCache::save = sub { return 1 };

my $uri = '/getaa?u=album-art';
my @results;

$cache->getAsync( $uri, sub { push @results, [@_] } );
my $failed_future = $client->{future};
$cache->getAsync( $uri, sub { push @results, [@_] } );

is( $client->{requests}, 1, 'coalesces requests for an in-flight album art URI' );
is( scalar @results, 0, 'does not invoke callbacks before the request completes' );

$failed_future->fail('upstream unavailable');

is( scalar @results, 2, 'completes all waiting callbacks after a request failure' );
is( $results[0]->[0], sha256_hex($uri), 'returns the cache key to each callback' );
ok( !defined $results[0]->[2], 'reports a missing blob after a request failure' );
is_deeply( $results[0], $results[1], 'returns the same result to coalesced requests' );

my $cache_hit_called = 0;
$cache->getAsync(
    $uri,
    sub {
        $cache_hit_called++;
        is( $_[0], sha256_hex($uri), 'returns cached results without another request' );
    }
);
is( $cache_hit_called, 1, 'invokes cached result callback immediately' );
is( $client->{requests}, 1, 'does not refetch a cached URI' );

local *Sonos::AlbumArtCache::resize     = sub { return $_[1] . ' resized' };
local *Sonos::AlbumArtCache::mimeTypeOf = sub { return 'image/jpeg' };
local *Sonos::AlbumArtCache::extensionOf = sub { return 'jpg' };
local *Sonos::AlbumArtCache::cacheDir    = sub { return '/tmp' };
local *Sonos::AlbumArtCache::write_file  = sub { return 1 };

my $successful_uri = '/getaa?u=another-album-art';
my $successful_future;
my @successful_result;
$cache->getAsync( $successful_uri, sub { @successful_result = @_ } );
$successful_future = $client->{future};

is( scalar @successful_result, 0, 'does not complete a successful request before its response arrives' );
$successful_future->succeed( bless( {}, 'TestAlbumArtResponse' ) );
is( $successful_result[1], 'image/jpeg', 'returns the detected image type' );
is( $successful_result[2], 'original image resized', 'returns the processed image blob' );

done_testing();
